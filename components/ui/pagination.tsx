import type { Route } from 'next'
import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'

interface PaginationProps {
  page: number
  pageCount: number
  /** Builds the href for a page number, keeping the other query params. */
  hrefFor: (page: number) => Route
  label?: string
}

const linkClass =
  'inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-50'
const disabledClass =
  'inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-400 opacity-60'

/** Previous / next navigation for server-rendered lists. Renders nothing for a single page. */
export function Pagination({ page, pageCount, hrefFor, label = 'Paginação' }: PaginationProps) {
  if (pageCount <= 1) return null

  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-3">
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} rel="prev" className={linkClass}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Anterior
        </Link>
      ) : (
        <span aria-disabled="true" className={disabledClass}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Anterior
        </span>
      )}

      <p className="text-sm text-slate-600" aria-current="page">
        Página {page} de {pageCount}
      </p>

      {page < pageCount ? (
        <Link href={hrefFor(page + 1)} rel="next" className={linkClass}>
          Próxima
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      ) : (
        <span aria-disabled="true" className={disabledClass}>
          Próxima
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </span>
      )}
    </nav>
  )
}
