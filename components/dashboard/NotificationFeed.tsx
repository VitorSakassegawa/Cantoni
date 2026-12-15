'use client'

import type { Route } from 'next'
import { useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import Section, { SectionEmpty } from '@/components/dashboard/Section'
import type { FeedItem } from '@/lib/insights'

interface NotificationFeedProps {
  id?: string
  title: string
  items: FeedItem[]
  emptyMessage: string
  initialVisibleCount?: number
  pageSize?: number
}

export default function NotificationFeed({
  id,
  title,
  items,
  emptyMessage,
  initialVisibleCount = 5,
  pageSize = 5,
}: NotificationFeedProps) {
  const [visibleCount, setVisibleCount] = useState(initialVisibleCount)
  const visibleItems = items.slice(0, visibleCount)
  const hasMore = items.length > visibleItems.length

  return (
    <Section id={id} title={title}>
      {items.length === 0 ? (
        <SectionEmpty>{emptyMessage}</SectionEmpty>
      ) : (
        <ul>
          {visibleItems.map((item) => (
            <li key={item.id} className="flex items-start justify-between gap-4 border-t border-slate-200 py-3">
              <div className="min-w-0 space-y-0.5">
                <p className="flex items-start gap-2 text-sm font-medium text-slate-900">
                  {item.severity === 'warning' ? (
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
                  ) : null}
                  <span>
                    {item.severity === 'warning' ? <span className="sr-only">Atenção: </span> : null}
                    {item.title}
                  </span>
                </p>
                <p className="text-sm text-slate-600">{item.description}</p>
                {item.meta ? <p className="text-xs text-slate-500">{item.meta}</p> : null}
              </div>
              {item.href ? (
                <Link
                  href={item.href as Route}
                  aria-label={`${item.actionLabel || 'Abrir'}: ${item.title}`}
                  className="inline-flex min-h-6 shrink-0 items-center text-sm text-blue-700 hover:underline"
                >
                  {item.actionLabel || 'Abrir'}
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {hasMore ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setVisibleCount((current) => current + pageSize)}
        >
          Mostrar mais {Math.min(pageSize, items.length - visibleItems.length)}
        </Button>
      ) : null}
    </Section>
  )
}
