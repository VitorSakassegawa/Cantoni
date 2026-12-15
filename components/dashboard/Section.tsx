import type { Route } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** A titled block on the page background: no box around it, so lists and numbers carry the weight. */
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
    <section id={id} className={cn('min-w-0 scroll-mt-6', className)}>
      <div className="mb-2 flex min-h-8 items-center justify-between gap-4">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {action ? (
          <Link
            href={action.href as Route}
            className="inline-flex min-h-8 shrink-0 items-center text-sm text-blue-700 hover:underline"
          >
            {action.label}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  )
}

/** Empty state for a section: one plain sentence. */
export function SectionEmpty({ children }: { children: ReactNode }) {
  return <p className="border-t border-slate-200 py-4 text-sm text-slate-600">{children}</p>
}
