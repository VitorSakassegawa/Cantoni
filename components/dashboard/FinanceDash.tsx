'use client'

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import Section from '@/components/dashboard/Section'
import { formatCurrency } from '@/lib/utils'

interface FinanceDashProps {
  mrr: number
  arrecadadoMes: number
  pendenteTotal: number
  projectionData: { month: string; value: number }[]
}

function formatPercentage(current: number, total: number) {
  if (total <= 0) {
    return 0
  }

  return Math.round((current / total) * 100)
}

function formatTooltipValue(value: number | string | ReadonlyArray<number | string> | undefined) {
  if (Array.isArray(value)) {
    return Number(value[0] ?? 0)
  }

  return Number(value ?? 0)
}

export default function FinanceDash({ mrr, arrecadadoMes, pendenteTotal, projectionData }: FinanceDashProps) {
  const percentageCollected = formatPercentage(arrecadadoMes, mrr)

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Section title="Financeiro do mês" action={{ href: '/professor/pagamentos', label: 'Ver financeiro' }}>
        <p className="text-3xl font-semibold tracking-tight text-slate-900">{formatCurrency(arrecadadoMes)}</p>
        <p className="mt-1 text-sm text-slate-600">recebidos de {formatCurrency(mrr)} previstos nos contratos ativos</p>
        <div
          role="progressbar"
          aria-label="Recebido no mês"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(100, percentageCollected)}
          className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-200"
        >
          <div className="h-full rounded-full bg-blue-600" style={{ width: `${Math.min(100, percentageCollected)}%` }} />
        </div>
        <dl className="mt-5">
          <div className="flex items-center justify-between border-t border-slate-200 py-3 text-sm">
            <dt className="text-slate-600">Recebido do previsto</dt>
            <dd className="font-medium text-slate-900">{percentageCollected}%</dd>
          </div>
          <div className="flex items-center justify-between border-t border-slate-200 py-3 text-sm">
            <dt className="text-slate-600">Em aberto, com atrasados</dt>
            <dd className="font-medium text-slate-900">{formatCurrency(pendenteTotal)}</dd>
          </div>
        </dl>
      </Section>

      <Section title="Parcelas por mês de vencimento">
        {projectionData.every((item) => item.value === 0) ? (
          <p className="text-sm text-slate-600">Nenhuma parcela vence nos próximos meses.</p>
        ) : (
        <div className="h-56 w-full pt-2">
          <ResponsiveContainer width="100%" height="100%">
              <BarChart data={projectionData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                  width={64}
                  tickFormatter={(value: number) => (value >= 1000 ? `${(value / 1000).toLocaleString('pt-BR')} mil` : String(value))}
                />
                <Tooltip
                  cursor={{ fill: 'var(--muted)' }}
                  contentStyle={{
                    backgroundColor: 'var(--card)',
                    color: 'var(--foreground)',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                    fontSize: '12px',
                  }}
                  formatter={(value: number | string | ReadonlyArray<number | string> | undefined) => [
                    formatCurrency(formatTooltipValue(value)),
                    'Vencimentos',
                  ]}
                />
                <Bar dataKey="value" radius={[4, 4, 0, 0]} barSize={32}>
                  {projectionData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={index === 0 ? 'var(--color-blue-600)' : 'var(--color-blue-300)'} />
                  ))}
                </Bar>
              </BarChart>
          </ResponsiveContainer>
        </div>
        )}
      </Section>
    </div>
  )
}
