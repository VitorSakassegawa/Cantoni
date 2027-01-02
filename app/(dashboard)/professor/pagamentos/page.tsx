import { getSession } from '@/lib/supabase/session'
export const dynamic = 'force-dynamic'
import { redirect } from 'next/navigation'
import PageHeader from '@/components/dashboard/PageHeader'
import Section from '@/components/dashboard/Section'
import { formatCurrency, formatDateOnly } from '@/lib/utils'
import PaymentListDisplay from '@/components/dashboard/PaymentListDisplay'
import WhatsAppLinkButton from '@/components/dashboard/WhatsAppLinkButton'
import { withEffectivePaymentStatus } from '@/lib/payments'
import { getEscalationTier, ESCALATION_META } from '@/lib/payment-escalation'
import { buildPaymentReminderMessage, buildWhatsAppUrl } from '@/lib/whatsapp'
import type { PaymentWithEffectiveStatus, StudentPaymentGroup } from '@/lib/dashboard-types'

export default async function PagamentosPage() {
  const { supabase, user, profile } = await getSession()
  if (!user) redirect('/login')
  if (profile?.role !== 'professor') redirect('/aluno')

  const { data: pagamentos } = await supabase
    .from('pagamentos')
    .select('id, contrato_id, parcela_num, valor, data_vencimento, data_pagamento, status, mercadopago_status, contratos(id, aluno_id, profiles(full_name, phone))')
    .order('data_vencimento')

  const pagamentosComStatus = ((pagamentos || []) as unknown as PaymentWithEffectiveStatus[]).map((payment) =>
    withEffectivePaymentStatus(payment as PaymentWithEffectiveStatus)
  ) as PaymentWithEffectiveStatus[]

  const atrasados = pagamentosComStatus.filter((payment) => payment.effectiveStatus === 'atrasado')
  const pendentes = pagamentosComStatus.filter((payment) => payment.effectiveStatus === 'pendente')
  const pagos = pagamentosComStatus.filter((payment) => payment.effectiveStatus === 'pago')

  const grouped = pagamentosComStatus.reduce<Record<number, StudentPaymentGroup>>((acc, payment) => {
    const contractId = payment.contrato_id

    if (!acc[contractId]) {
      acc[contractId] = {
        contratoId: contractId,
        alunoId: payment.contratos?.aluno_id,
        studentName: payment.contratos?.profiles?.full_name || 'Desconhecido',
        studentPhone: payment.contratos?.profiles?.phone || null,
        totalValue: 0,
        openValue: 0,
        paidCount: 0,
        totalCount: 0,
        status: 'Em dia',
        installments: [],
      }
    }

    acc[contractId].totalCount++
    acc[contractId].totalValue += payment.valor

    if (payment.effectiveStatus === 'pago') {
      acc[contractId].paidCount++
    } else {
      acc[contractId].openValue += payment.valor
      if (payment.effectiveStatus === 'atrasado') {
        acc[contractId].status = 'Atrasado'
      }
    }

    acc[contractId].installments.push({
      id: payment.id,
      parcela_num: payment.parcela_num,
      valor: payment.valor,
      data_vencimento: payment.data_vencimento,
      status: payment.effectiveStatus,
      mercadopago_status: payment.mercadopago_status,
    })

    return acc
  }, {})

  const sortedGroups = Object.values(grouped).sort((a, b) => {
    if (a.status === 'Atrasado' && b.status !== 'Atrasado') return -1
    if (a.status !== 'Atrasado' && b.status === 'Atrasado') return 1
    return 0
  })

  // Dunning ladder: classify each overdue payment by days late + pre-fill a
  // WhatsApp message the professor reviews and sends (nothing is auto-sent).
  // São Paulo calendar day (en-CA → YYYY-MM-DD), so the tier doesn't shift a day
  // near midnight BRT vs UTC.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
  const escalationRows = atrasados
    .map((payment) => {
      const esc = getEscalationTier(payment.data_vencimento, today)
      if (!esc) return null
      const studentName = payment.contratos?.profiles?.full_name || 'Aluno(a)'
      const amount = formatCurrency(payment.valor)
      const dueDate = formatDateOnly(payment.data_vencimento)
      const message = buildPaymentReminderMessage({ tier: esc.tier, studentName, amount, dueDate, daysOverdue: esc.days })
      return {
        id: payment.id,
        studentName,
        amount,
        dueDate,
        parcela: payment.parcela_num,
        tier: esc.tier,
        days: esc.days,
        href: buildWhatsAppUrl(payment.contratos?.profiles?.phone, message),
      }
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .sort((a, b) => b.days - a.days)

  const sum = (payments: PaymentWithEffectiveStatus[]) => payments.reduce((acc, payment) => acc + Number(payment.valor || 0), 0)
  const invoices = (count: number) => `${count} parcela${count === 1 ? '' : 's'}`
  const totals = [
    { label: 'Recebido', value: sum(pagos), detail: invoices(pagos.length), bar: 'bg-blue-600' },
    { label: 'A vencer', value: sum(pendentes), detail: invoices(pendentes.length), bar: 'bg-slate-300' },
    { label: 'Em atraso', value: sum(atrasados), detail: invoices(atrasados.length), bar: 'bg-red-500' },
  ]
  const grandTotal = totals.reduce((acc, item) => acc + item.value, 0)

  return (
    <div className="space-y-6">
      <PageHeader title="Financeiro" description="Todas as parcelas, por aluno" />

      <section aria-label="Resumo" className="surface p-5 sm:p-6">
        <dl className="grid gap-5 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-slate-200">
          {totals.map((item) => (
            <div key={item.label} className="sm:px-6 sm:first:pl-0 sm:last:pr-0">
              <dt className="flex items-center gap-2 text-sm text-slate-600">
                <span className={`h-2 w-2 rounded-full ${item.bar}`} aria-hidden="true" />
                {item.label}
              </dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-slate-900">
                {formatCurrency(item.value)}
              </dd>
              <dd className="text-sm text-slate-500">{item.detail}</dd>
            </div>
          ))}
        </dl>
        {grandTotal > 0 ? (
          <div className="mt-6 flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
            {totals.map((item) =>
              item.value > 0 ? (
                <div key={item.label} className={item.bar} style={{ width: `${(item.value / grandTotal) * 100}%` }} />
              ) : null
            )}
          </div>
        ) : null}
      </section>

      {escalationRows.length > 0 ? (
        <Section title="Para cobrar">
          <ul>
            {escalationRows.map((row) => (
              <li
                key={row.id}
                className="flex flex-col gap-3 border-t border-slate-200 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900">
                    {row.studentName}
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${ESCALATION_META[row.tier].badgeClass}`}>
                      {ESCALATION_META[row.tier].label}
                    </span>
                  </p>
                  <p className="text-sm text-slate-600">
                    Parcela {row.parcela}, {row.amount}. Venceu em {row.dueDate}, {row.days} dia{row.days === 1 ? '' : 's'}{' '}
                    de atraso.
                  </p>
                </div>
                <WhatsAppLinkButton href={row.href} label="Cobrar no WhatsApp" className="shrink-0" />
              </li>
            ))}
          </ul>
          <p className="border-t border-slate-200 pt-3 text-sm text-slate-500">
            A mensagem abre pronta no WhatsApp; você revisa antes de enviar.
          </p>
        </Section>
      ) : null}

      <PaymentListDisplay groups={sortedGroups} />
    </div>
  )
}
