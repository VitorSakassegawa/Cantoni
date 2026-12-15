import PageHeader from '@/components/dashboard/PageHeader'
import { createClient } from '@/lib/supabase/server'
export const dynamic = 'force-dynamic'
import { redirect } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { formatCurrency, formatDate, formatDateOnly } from '@/lib/utils'
import PaymentWrapper from '@/components/dashboard/PaymentWrapper'
import { getMercadoPagoStatusCopy, withEffectivePaymentStatus, hasUsablePix } from '@/lib/payments'
import type { PaymentContractSummary, PaymentWithEffectiveStatus } from '@/lib/dashboard-types'

type ProfileSummary = {
  full_name: string
  email: string
}

type StudentOverdueItem = {
  id: number
  contratoId: number
  parcela: number
  valor: number
  dataVencimento: string
}

type PaymentRow = PaymentWithEffectiveStatus & {
  data_pagamento?: string | null
}

function paymentStatusLabel(status: PaymentWithEffectiveStatus['effectiveStatus']) {
  return status === 'atrasado' ? 'Em atraso' : status === 'pendente' ? 'Pendente' : 'Pago'
}

function paymentStatusBadgeClass(status: PaymentWithEffectiveStatus['effectiveStatus']) {
  return status === 'pago'
    ? 'bg-emerald-50 text-emerald-700'
    : status === 'atrasado'
      ? 'bg-rose-50 text-rose-700'
      : 'bg-amber-50 text-amber-700'
}

export default async function AlunoPagamentosPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, email')
    .eq('id', user.id)
    .single()

  const { data: contratos } = await supabase
    .from('contratos')
    .select('id, data_inicio, data_fim, status')
    .eq('aluno_id', user.id)
    .neq('status', 'cancelado')
    .order('data_inicio', { ascending: false })

  const contractRows = (contratos || []) as PaymentContractSummary[]
  const contratoIds = contractRows.map((contrato) => contrato.id)

  const { data: pagamentos } = await supabase
    .from('pagamentos')
    .select('*')
    .in('contrato_id', contratoIds.length > 0 ? contratoIds : [-1])
    .order('data_vencimento', { ascending: true })
    .order('parcela_num', { ascending: true })

  const pagamentosComStatus = ((pagamentos || []) as PaymentRow[]).map((payment) =>
    withEffectivePaymentStatus(payment)
  ) as PaymentWithEffectiveStatus[]

  const totalPorContrato = pagamentosComStatus.reduce<Record<number, number>>((acc, payment) => {
    acc[payment.contrato_id] = (acc[payment.contrato_id] || 0) + 1
    return acc
  }, {})

  const pagamentosAgrupados = contractRows
    .map((contrato) => ({
      contrato,
      pagamentos: pagamentosComStatus.filter((payment) => payment.contrato_id === contrato.id),
    }))
    .filter((grupo) => grupo.pagamentos.length > 0)

  const overduePayments = pagamentosComStatus.filter(
    (payment) => payment.effectiveStatus === 'atrasado'
  )
  const overdueItems: StudentOverdueItem[] = overduePayments.map((payment) => ({
    id: payment.id,
    contratoId: payment.contrato_id,
    parcela: payment.parcela_num,
    valor: payment.valor,
    dataVencimento: payment.data_vencimento,
  }))

  const overdueCount = overduePayments.length
  const pendingCount = pagamentosComStatus.filter(
    (payment) => payment.effectiveStatus === 'pendente'
  ).length
  const paidCount = pagamentosComStatus.filter((payment) => payment.effectiveStatus === 'pago').length
  const openAmount = pagamentosComStatus
    .filter((payment) => payment.effectiveStatus !== 'pago')
    .reduce((acc, payment) => acc + payment.valor, 0)

  const userProfile = profile as ProfileSummary | null

  return (
    <div className="mx-auto max-w-6xl space-y-10 animate-fade-in pb-20">
      <PageHeader title="Financeiro" description="Parcelas, vencimentos e pagamentos" />

      <dl className="grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-4">
        {[
          { label: 'Em aberto', value: formatCurrency(openAmount) },
          { label: 'Pendentes', value: pendingCount },
          { label: 'Atrasadas', value: overdueCount },
          { label: 'Pagas', value: paidCount },
        ].map((item) => (
          <div key={item.label}>
            <dt className="text-sm text-slate-600">{item.label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-slate-900">{item.value}</dd>
          </div>
        ))}
      </dl>

      {overdueItems.length > 0 ? (
        <Card className="overflow-hidden border-none bg-rose-50">
          <CardHeader className="border-b border-rose-100 bg-rose-100/60">
            <CardTitle className="text-base font-semibold text-slate-900">
              Pagamentos que precisam de atenção
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 p-6">
            {overdueItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 rounded-lg border border-rose-200 bg-white p-4 md:flex-row md:items-center md:justify-between"
              >
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900">
                    Contrato #{item.contratoId} • Parcela {item.parcela}
                  </p>
                  <p className="text-xs text-slate-600">
                    Vencida em {formatDate(item.dataVencimento)} • valor {formatCurrency(item.valor)}
                  </p>
                </div>
                <Badge className="w-fit border-none bg-rose-600 px-3 py-1 text-xs font-medium text-white">
                  Em atraso
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div className="space-y-8">
        {pagamentosAgrupados.map(({ contrato, pagamentos }) => (
          <Card key={contrato.id} className="glass-card overflow-hidden border-none">
            <CardHeader className="border-b border-slate-200 bg-slate-100/50 p-8">
              <CardTitle className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between text-base font-semibold text-slate-900">
                <div className="flex items-center gap-3">
                  <span>Contrato #{contrato.id}</span>
                </div>
                <span className="text-xs normal-case text-slate-400">
                  {formatDateOnly(contrato.data_inicio)} - {formatDateOnly(contrato.data_fim)}
                </span>
              </CardTitle>
            </CardHeader>

            <CardContent className="p-0">
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                      <th scope="col" className="px-8 py-4 text-sm font-medium">
                        Parcela
                      </th>
                      <th scope="col" className="px-4 py-4 text-sm font-medium">
                        Valor
                      </th>
                      <th scope="col" className="px-4 py-4 text-sm font-medium">
                        Vencimento
                      </th>
                      <th scope="col" className="px-4 py-4 text-sm font-medium">
                        Situação
                      </th>
                      <th scope="col" className="px-4 py-4 text-sm font-medium">
                        Data de pagamento
                      </th>
                      <th scope="col" className="px-8 py-4 text-right text-sm font-medium">
                        Ação / Status
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {pagamentos.map((payment) => {
                      const processorCopy = getMercadoPagoStatusCopy(payment.mercadopago_status)

                      return (
                      <tr
                        key={payment.id}
                        className="transition-colors hover:bg-slate-50"
                      >
                        <td className="px-8 py-4">
                          <span className="text-sm font-semibold text-slate-900">{payment.parcela_num}</span>
                          <span className="text-xs font-medium text-slate-400">
                            {' '}
                            /{String(totalPorContrato[payment.contrato_id] || pagamentos.length).padStart(2, '0')}
                          </span>
                        </td>

                        <td className="px-4 py-4 text-sm font-semibold text-slate-900">
                          {formatCurrency(payment.valor)}
                        </td>

                        <td className="px-4 py-4 text-xs font-medium text-slate-500">
                          {formatDate(payment.data_vencimento)}
                        </td>

                        <td className="px-4 py-4">
                          <div className="flex flex-col items-start gap-2">
                            <Badge
                              className={`border-none px-3 py-1 text-xs font-medium ${paymentStatusBadgeClass(payment.effectiveStatus)}`}
                            >
                              {paymentStatusLabel(payment.effectiveStatus)}
                            </Badge>

                            {payment.effectiveStatus !== 'pago' && hasUsablePix(payment) ? (
                              <>
                                <p className="pl-1 text-xs font-medium text-blue-600">
                                  PIX gerado
                                </p>
                                <p className="max-w-[190px] pl-1 text-xs font-medium leading-relaxed text-slate-400">
                                  Aguardando compensação do Mercado Pago.
                                </p>
                              </>
                            ) : payment.effectiveStatus !== 'pago' && processorCopy ? (
                              <>
                                <p className="pl-1 text-xs font-medium text-slate-500">
                                  {processorCopy.shortLabel}
                                </p>
                                <p className="max-w-[220px] pl-1 text-xs font-medium leading-relaxed text-slate-400">
                                  {processorCopy.detail}
                                </p>
                              </>
                            ) : null}
                          </div>
                        </td>

                        <td className="px-4 py-4 text-xs font-medium text-slate-600">
                          {payment.data_pagamento ? (
                            formatDate(payment.data_pagamento)
                          ) : (
                            <span aria-label="Ainda não paga">–</span>
                          )}
                        </td>

                        <td className="px-8 py-4 text-right">
                          {payment.effectiveStatus !== 'pago' ? (
                            <div className="flex justify-end">
                              <PaymentWrapper
                                paymentId={String(payment.id)}
                                amount={Number(payment.valor)}
                                email={userProfile?.email || ''}
                                nome={userProfile?.full_name || ''}
                                hasPixGenerated={hasUsablePix(payment)}
                                pixQrCodeBase64={payment.pix_qrcode_base64 || null}
                                pixCopyPaste={payment.pix_copia_cola || null}
                              />
                            </div>
                          ) : (
                            <Badge
                              variant="success"
                              className="rounded-lg px-3 py-1 text-xs font-medium"
                            >
                              Pago
                            </Badge>
                          )}
                        </td>
                      </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile: cards em vez de tabela (evita scroll horizontal e botões na borda) */}
              <div className="space-y-4 p-5 md:hidden">
                {pagamentos.map((payment) => {
                  const processorCopy = getMercadoPagoStatusCopy(payment.mercadopago_status)
                  const total = String(
                    totalPorContrato[payment.contrato_id] || pagamentos.length
                  ).padStart(2, '0')

                  return (
                    <div
                      key={payment.id}
                      className="rounded-lg border border-slate-200 p-5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-medium text-slate-400">
                            Parcela
                          </p>
                          <p className="text-sm font-semibold text-slate-900">
                            {payment.parcela_num}
                            <span className="font-medium text-slate-400">/{total}</span>
                          </p>
                        </div>
                        <Badge
                          className={`border-none px-3 py-1 text-xs font-medium ${paymentStatusBadgeClass(payment.effectiveStatus)}`}
                        >
                          {paymentStatusLabel(payment.effectiveStatus)}
                        </Badge>
                      </div>

                      <div className="mt-4 flex items-end justify-between gap-3">
                        <div>
                          <p className="text-xs font-medium text-slate-400">
                            Valor
                          </p>
                          <p className="text-2xl font-semibold tracking-tight text-slate-900">
                            {formatCurrency(payment.valor)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-medium text-slate-400">
                            Vencimento
                          </p>
                          <p className="text-sm font-medium text-slate-600">
                            {formatDate(payment.data_vencimento)}
                          </p>
                        </div>
                      </div>

                      {payment.data_pagamento ? (
                        <p className="mt-3 text-xs font-medium text-slate-500">
                          Pago em {formatDate(payment.data_pagamento)}
                        </p>
                      ) : null}

                      {payment.effectiveStatus !== 'pago' && hasUsablePix(payment) ? (
                        <p className="mt-3 rounded-lg bg-blue-50 px-3 py-2 text-xs font-medium leading-relaxed text-blue-700">
                          PIX gerado — aguardando compensação do Mercado Pago (até ~30 min).
                        </p>
                      ) : payment.effectiveStatus !== 'pago' && processorCopy ? (
                        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium leading-relaxed text-slate-500">
                          {processorCopy.detail}
                        </p>
                      ) : null}

                      {payment.effectiveStatus !== 'pago' ? (
                        <div className="mt-4">
                          <PaymentWrapper
                            paymentId={String(payment.id)}
                            amount={Number(payment.valor)}
                            email={userProfile?.email || ''}
                            nome={userProfile?.full_name || ''}
                            hasPixGenerated={hasUsablePix(payment)}
                            pixQrCodeBase64={payment.pix_qrcode_base64 || null}
                            pixCopyPaste={payment.pix_copia_cola || null}
                            buttonClassName="h-12 w-full"
                          />
                        </div>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
