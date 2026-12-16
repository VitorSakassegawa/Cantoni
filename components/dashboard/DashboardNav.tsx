'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { isActivePath, navGroups, type DashboardRole } from './nav-config'

/** Grouped navigation shared by the desktop sidebar and the phone "Mais" sheet. */
export default function DashboardNav({
  role,
  label = 'Navegação principal',
  onNavigate,
  className,
}: {
  role: DashboardRole
  label?: string
  onNavigate?: () => void
  className?: string
}) {
  const pathname = usePathname()

  return (
    <nav aria-label={label} className={cn('space-y-5', className)}>
      {navGroups(role).map((group, index) => (
        <div key={group.label ?? index}>
          {group.label ? <p className="mb-1.5 px-3 text-xs font-medium text-slate-500">{group.label}</p> : null}
          <ul className="space-y-0.5">
            {group.items.map(({ href, label: itemLabel, icon: Icon }) => {
              const active = isActivePath(pathname, href)
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex h-11 items-center gap-3 rounded-xl px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 lg:h-9',
                      active
                        ? 'nav-active font-medium'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    {itemLabel}
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )
}
