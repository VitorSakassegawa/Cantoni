'use client'

import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Initials } from '@/components/ui/initials'
import { getMercadoPagoStatusCopy } from '@/lib/payments'
import { formatCurrency, formatDateOnly } from '@/lib/utils'
import { ChevronRight } from 'lucide-react'
import type { StudentPaymentGroup } from '@/lib/dashboard-types'
import WhatsAppLinkButton from '@/components/dashboard/WhatsAppLinkButton'
import ManualPaymentButton from '@/components/dashboard/ManualPaymentButton'
import { canReopenPayment } from '@/lib/manual-payment'
import { buildPaymentWhatsAppMessage, buildWhatsAppUrl } from '@/lib/whatsapp'

const PAGE_SIZE = 20

interface PaymentListDisplayProps {
  groups: StudentPaymentGroup[]
}

export default function PaymentListDisplay({ groups }: PaymentListDisplayProps) {
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [filter, setFilterState] = useState<'todos' | 'em_dia' | 'atrasado'>('todos')
  // Long lists render in steps so the page stays light as contracts pile up.
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const setFilter = (next: 'todos' | 'em_dia' | 'atrasado') => {
    setFilterState(next)
    setVisibleCount(PAGE_SIZE)
  }

  const filteredGroups = groups.filter((group) => {
    if (filter === 'todos') return true
    if (filter === 'em_dia') return group.status === 'Em dia'
    if (filter === 'atrasado') return group.status === 'Atrasado'
    return true
  })

  const filters = [
    { key: 'todos' as const, label: 'Todos', count: groups.length },
    { key: 'em_dia' as const, label: 'Em dia', count: groups.filter((group) => group.status === 'Em dia').length },
    { key: 'atrasado' as const, label: 'Atrasados', count: groups.filter((group) => group.status === 'Atrasado').length },
  ]

  const visibleGroups = filteredGroups.slice(0, visibleCount)
  const hiddenCount = filteredGroups.length - visibleGroups.length

  const toggleExpand = (id: number) => {
    setExpandedId((prev) => (prev === id ? null : id))
  }

  const getWhatsAppHref = (group: StudentPaymentGroup) => {
    const firstOpenInstallment = group.installments.find(
      (installment) => installment.status !== 'pago'
    )

    if (!firstOpenInstallment) {
      return null
    }

    return buildWhatsAppUrl(
      group.studentPhone,
      buildPaymentWhatsAppMessage({
        studentName: group.studentName,
        amount: formatCurrency(firstOpenInstallment.valor),
        dueDate: formatDateOnly(firstOpenInstallment.data_vencimento),
        installmentLabel: `parcela ${firstOpenInstallment.parcela_num}/${group.totalCount}`,
      })
    )
  }

  return (
    <section aria-label="Parcelas por aluno" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-slate-900">Por aluno</h2>
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
          {filters.map(({ key, label, count }) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={`h-8 rounded-md px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                filter === key ? 'bg-white font-medium text-slate-900' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label} ({count})
            </button>
          ))}
        </div>
      </div>

      <div className="divide-y divide-slate-200 overflow-hidden surface">
        {visibleGroups.length === 0 ? (
          <p className="px-6 py-8 text-sm text-slate-600">Nenhum aluno neste filtro.</p>
        ) : null}
        {visibleGroups.map((group) => {
          const whatsappHref = getWhatsAppHref(group)
          const expanded = expandedId === group.contratoId
          const panelId = `parcelas-${group.contratoId}`

          return (
            <div key={group.contratoId}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pr-4 transition-colors hover:bg-slate-50">
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  onClick={() => toggleExpand(group.contratoId)}
                  className="flex min-h-16 min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
                >
                  <ChevronRight
                    className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${expanded ? 'rotate-90' : ''}`}
                    aria-hidden="true"
                  />
                  <Initials name={group.studentName} className="max-sm:hidden" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">{group.studentName}</span>
                    <span className="block text-sm text-slate-500">
                      {group.paidCount} de {group.totalCount} pagas, contrato {group.contratoId}
                    </span>
                  </span>
                  <span className="hidden w-32 shrink-0 text-right text-sm tabular-nums sm:block">
                    <span className="block text-slate-900">{formatCurrency(group.openValue)}</span>
                    <span className="block text-slate-500">em aberto</span>
                  </span>
                  <span className="hidden w-32 shrink-0 text-right text-sm tabular-nums lg:block">
                    <span className="block text-slate-900">{formatCurrency(group.totalValue)}</span>
                    <span className="block text-slate-500">total</span>
                  </span>
                  <span className="w-24 shrink-0 text-right">
                    <Badge variant={group.status === 'Atrasado' ? 'destructive' : 'success'}>{group.status}</Badge>
                  </span>
                </button>
                <div className="hidden w-36 justify-end md:flex">
                  <WhatsAppLinkButton href={whatsappHref} label="WhatsApp" />
                </div>
              </div>

              {expanded ? (
                <div id={panelId} className="border-t border-slate-200 px-4 py-5 md:px-6">
                  <div className="mb-4 md:hidden">
                    <WhatsAppLinkButton href={whatsappHref} label="Cobrar no WhatsApp" />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {group.installments.map((installment) => {
                      const processorCopy = getMercadoPagoStatusCopy(
                        installment.mercadopago_status || null
                      )

                      return (
                        <div
                          key={installment.id}
                          className="rounded-lg border border-slate-200 p-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-sm text-slate-500">
                                Parcela {installment.parcela_num} de {group.totalCount}
                              </p>
                              <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">
                                {formatCurrency(installment.valor)}
                              </p>
                              <p className="text-sm text-slate-600">
                                Vencimento {formatDateOnly(installment.data_vencimento)}
                              </p>
                            </div>
                            <Badge
                              className="capitalize"
                              variant={
                                installment.status === 'pago'
                                  ? 'success'
                                  : installment.status === 'atrasado'
                                    ? 'destructive'
                                    : 'warning'
                              }
                            >
                              {installment.status}
                            </Badge>
                          </div>
                          {processorCopy && installment.status !== 'pago' ? (
                            <p className="mt-3 text-xs font-medium leading-relaxed text-slate-400">
                              {processorCopy.shortLabel}. {processorCopy.detail}
                            </p>
                          ) : null}
                          {installment.status !== 'pago' && installment.valor > 0 ? (
                            <ManualPaymentButton
                              pagamentoId={installment.id}
                              label={`Parcela ${installment.parcela_num}/${group.totalCount} de ${group.studentName}`}
                              valor={installment.valor}
                              mode="marcar"
                            />
                          ) : null}
                          {canReopenPayment(installment) ? (
                            <ManualPaymentButton
                              pagamentoId={installment.id}
                              label={`Parcela ${installment.parcela_num}/${group.totalCount} de ${group.studentName}`}
                              valor={installment.valor}
                              mode="reabrir"
                            />
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          )
        })}
      </div>

      {hiddenCount > 0 ? (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
            className="inline-flex h-11 items-center rounded-lg border border-slate-100 bg-white px-6 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50"
          >
            Mostrar mais {Math.min(PAGE_SIZE, hiddenCount)} de {hiddenCount}
          </button>
        </div>
      ) : null}
    </section>
  )
}
