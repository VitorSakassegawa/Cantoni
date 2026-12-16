import type { Route } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** A titled panel: one subject per box, with the title on its own strip. */
export default function Section({
  id,
  title,
  action,
  className,
  children,
}: {
  id?: string
  title: string
  action?: { href: string; label: string }
  className?: string
  children: ReactNode
}) {
  return (
    <section id={id} className={cn('surface min-w-0 scroll-mt-20 overflow-hidden', className)}>
      <div className="flex min-h-13 items-center justify-between gap-4 border-b border-slate-200 bg-slate-50 px-5 py-2">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {action ? (
          <Link
            href={action.href as Route}
            className="inline-flex min-h-8 shrink-0 items-center text-sm text-blue-700 hover:underline"
          >
            {action.label}
          </Link>
        ) : null}
      </div>
      <div className="panel-body">{children}</div>
    </section>
  )
}

/** Empty state for a section: one plain sentence. */
export function SectionEmpty({ children }: { children: ReactNode }) {
  return <p className="border-t border-slate-200 py-4 text-sm text-slate-600">{children}</p>
}
