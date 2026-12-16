'use client'

import { usePathname } from 'next/navigation'
import ThemeToggle from '@/components/theme/ThemeToggle'
import { BRAND_TAGLINE } from './Brand'
import { isActivePath, navGroups, type DashboardRole } from './nav-config'

/** Glass bar of the desktop layout: where you are, and the theme switch. */
export default function TopBar({ role }: { role: DashboardRole }) {
  const pathname = usePathname()
  const group = navGroups(role).find((entry) => entry.items.some((item) => isActivePath(pathname, item.href)))
  const item = group?.items.find((entry) => isActivePath(pathname, entry.href))
  const here = item?.label ?? (pathname.endsWith('/perfil') ? 'Meu perfil' : null)

  return (
    <div className="glass-bar sticky top-0 z-20 hidden h-14 items-center justify-between gap-6 border-b px-10 lg:flex">
      <p className="flex min-w-0 items-center gap-2 text-sm text-slate-600">
        <span className="truncate">{group?.label ?? BRAND_TAGLINE}</span>
        {here ? (
          <>
            <span aria-hidden="true" className="text-slate-400">
              /
            </span>
            <span className="truncate font-medium text-slate-900">{here}</span>
          </>
        ) : null}
      </p>
      <ThemeToggle className="bg-transparent" />
    </div>
  )
}
