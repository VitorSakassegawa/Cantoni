import type { Route } from 'next'
import Link from 'next/link'
import { LogOut } from 'lucide-react'
import ThemeToggle from '@/components/theme/ThemeToggle'
import type { DashboardRole } from './nav-config'

/** Who is signed in and sign out. The phone menu also carries the theme switch. */
export default function AccountPanel({
  role,
  name,
  onNavigate,
  showTheme = false,
}: {
  role: DashboardRole
  name?: string | null
  onNavigate?: () => void
  showTheme?: boolean
}) {
  return (
    <div className={showTheme ? 'space-y-3' : 'space-y-1'}>
      <Link
        href={(role === 'professor' ? '/professor/perfil' : '/aluno/perfil') as Route}
        onClick={onNavigate}
        className="flex items-center gap-3 rounded-lg p-2 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <span
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-linear-to-b from-[#4c7ae8] to-[#2a56cc] text-sm font-semibold text-[#fff] shadow-[inset_0_1px_0_rgb(255_255_255/0.3),0_2px_6px_-2px_rgb(10_20_50/0.6)]"
        >
          {name?.trim().charAt(0).toUpperCase() || 'C'}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-slate-900" title={name ?? undefined}>
            {name || 'Minha conta'}
          </span>
          <span className="block text-xs text-slate-500">Meu perfil</span>
        </span>
      </Link>

      <div className="flex items-center justify-between gap-2 px-2">
        {showTheme ? <ThemeToggle /> : null}
        <form action="/api/auth/signout" method="POST">
          <button
            type="submit"
            className="inline-flex h-9 items-center gap-2.5 rounded-lg px-2 text-sm text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            Sair
          </button>
        </form>
      </div>
    </div>
  )
}
