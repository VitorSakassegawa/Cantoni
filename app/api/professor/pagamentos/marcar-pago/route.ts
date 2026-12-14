import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { requireProfessor } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase/server'
import { logActivityBestEffort } from '@/lib/activity-log'
import { ContractService } from '@/lib/services/contract-service'
import { canReopenPayment, resolveManualPayment } from '@/lib/manual-payment'
import { isDueDatePast } from '@/lib/dates'

type ContractRef = { id: number; aluno_id: string | null }

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status })
}

/**
 * Records (or reopens) a payment received outside Mercado Pago: cash, boleto,
 * a direct PIX. Professor only.
 */
export async function POST(request: NextRequest) {
  let professorId: string
  try {
    const { user } = await requireProfessor()
    professorId = user.id
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Não autorizado'
    return errorResponse(message, message.includes('apenas professores') ? 403 : 401)
  }

  const body = (await request.json().catch(() => null)) as {
    pagamentoId?: unknown
    acao?: unknown
    forma?: unknown
    dataPagamento?: unknown
  } | null

  const pagamentoId = Number(body?.pagamentoId)
  if (!Number.isInteger(pagamentoId) || pagamentoId <= 0) {
    return errorResponse('Pagamento inválido.', 400)
  }

  const acao = body?.acao === 'reabrir' ? 'reabrir' : 'marcar'
  const supabase = await createServiceClient()

  const { data: payment, error: paymentError } = await supabase
    .from('pagamentos')
    .select(
      'id, contrato_id, parcela_num, valor, status, data_vencimento, data_pagamento, forma, mercadopago_id, mercadopago_status, contratos(id, aluno_id)'
    )
    .eq('id', pagamentoId)
    .maybeSingle()

  if (paymentError) {
    return errorResponse('Falha ao carregar o pagamento.', 500)
  }
  if (!payment) {
    return errorResponse('Pagamento não encontrado.', 404)
  }

  const contractRaw = payment.contratos as ContractRef | ContractRef[] | null
  const contract = Array.isArray(contractRaw) ? contractRaw[0] : contractRaw

  if (acao === 'reabrir') {
    if (!canReopenPayment(payment)) {
      return errorResponse('Só é possível reabrir uma parcela marcada como paga manualmente.', 409)
    }

    const reopenedStatus = isDueDatePast(payment.data_vencimento) ? 'atrasado' : 'pendente'
    const { data: reopened, error: reopenError } = await supabase
      .from('pagamentos')
      .update({ status: reopenedStatus, data_pagamento: null })
      .eq('id', pagamentoId)
      .eq('status', 'pago')
      .select('id')
      .maybeSingle()

    if (reopenError) {
      return errorResponse('Falha ao reabrir a parcela.', 500)
    }
    if (!reopened) {
      return errorResponse('A parcela foi alterada por outra operação. Atualize a página.', 409)
    }

    await logActivityBestEffort({
      actorUserId: professorId,
      targetUserId: contract?.aluno_id,
      contractId: payment.contrato_id,
      paymentId: payment.id,
      eventType: 'payment.manual_reopened',
      title: 'Pagamento manual desfeito',
      description: `A parcela ${payment.parcela_num} voltou a ficar em aberto.`,
      severity: 'warning',
      metadata: { previousPaidAt: payment.data_pagamento, previousMethod: payment.forma },
    })
  } else {
    let resolved: ReturnType<typeof resolveManualPayment>
    try {
      resolved = resolveManualPayment({
        payment,
        method: body?.forma,
        paidAt: body?.dataPagamento,
      })
    } catch (error) {
      return errorResponse(error instanceof Error ? error.message : 'Dados inválidos.', 400)
    }

    // The status filter makes this safe against a webhook or a second click
    // landing at the same time: only one of them marks the instalment paid.
    const { data: updated, error: updateError } = await supabase
      .from('pagamentos')
      .update({ status: 'pago', data_pagamento: resolved.paidAt, forma: resolved.method })
      .eq('id', pagamentoId)
      .neq('status', 'pago')
      .select('id')
      .maybeSingle()

    if (updateError) {
      return errorResponse('Falha ao registrar o pagamento.', 500)
    }
    if (!updated) {
      return errorResponse('Esta parcela já está paga.', 409)
    }

    await logActivityBestEffort({
      actorUserId: professorId,
      targetUserId: contract?.aluno_id,
      contractId: payment.contrato_id,
      paymentId: payment.id,
      eventType: 'payment.manual_paid',
      title: 'Pagamento registrado manualmente',
      description: `Parcela ${payment.parcela_num} marcada como paga (${resolved.method}).`,
      severity: 'success',
      metadata: {
        method: resolved.method,
        paidAt: resolved.paidAt,
        amount: Number(payment.valor),
        // A charge may still be open at the processor; if the student also pays
        // it there, the webhook will report it against this instalment.
        hadOpenProcessorCharge: Boolean(payment.mercadopago_id),
      },
    })
  }

  try {
    await ContractService.syncFinancialStatus(String(payment.contrato_id))
  } catch (error) {
    console.error('Financial status sync failed after manual payment:', error)
  }

  revalidatePath('/professor/pagamentos')
  revalidatePath('/professor')
  revalidatePath('/aluno/pagamentos')

  return NextResponse.json({ success: true })
}
