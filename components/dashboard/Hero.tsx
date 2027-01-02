import type { ReactNode } from 'react'

/** Opening of both home screens: greeting, the next lesson and the numbers of the moment. */
export default function Hero({
  title,
  description,
  action,
  aside,
  children,
}: {
  title: string
  description: string
  action?: ReactNode
  aside?: ReactNode
  children?: ReactNode
}) {
  return (
    <section aria-label="Resumo" className="dark brand-panel brand-sheen space-y-6 rounded-3xl p-5 sm:p-8">
      <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-[2rem] sm:leading-tight">{title}</h1>
          <p className="text-sm text-slate-700 sm:text-base">{description}</p>
          {action ? <div className="pt-3">{action}</div> : null}
        </div>
        {aside}
      </div>
      {children}
    </section>
  )
}

export function HeroStats({ items }: { items: { label: string; value: ReactNode; detail?: string; progress?: number }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-[repeat(auto-fit,minmax(0,1fr))]">
      {items.map((item) => (
        <div key={item.label} className="glass-tile px-4 py-3.5 sm:px-5 sm:py-4 max-lg:last:odd:col-span-2">
          <dt className="text-xs text-slate-700">{item.label}</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums tracking-tight text-slate-900 sm:text-2xl">{item.value}</dd>
          {item.progress !== undefined ? (
            <dd aria-hidden="true" className="my-1.5 h-1.5 overflow-hidden rounded-full bg-[rgb(255_255_255/0.16)]">
              <div className="h-full rounded-full bg-[#8fb2ff]" style={{ width: `${Math.min(100, item.progress)}%` }} />
            </dd>
          ) : null}
          {item.detail ? <dd className="text-xs text-slate-700">{item.detail}</dd> : null}
        </div>
      ))}
    </dl>
  )
}
