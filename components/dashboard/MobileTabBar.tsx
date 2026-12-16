'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { Menu, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import AccountPanel from './AccountPanel'
import DashboardNav from './DashboardNav'
import { isActivePath, mobilePrimaryItems, type DashboardRole } from './nav-config'

const tabClass =
  'flex h-16 w-full flex-col items-center justify-center gap-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500'

/** Phone navigation: four destinations at thumb reach, the rest behind "Mais". */
export default function MobileTabBar({ role, name }: { role: DashboardRole; name?: string | null }) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const items = mobilePrimaryItems(role)
  const inPrimary = items.some((item) => isActivePath(pathname, item.href))

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 glass-bar border-t pb-[env(safe-area-inset-bottom)] lg:hidden">
      <nav aria-label="Navegação principal">
        <ul className="grid grid-cols-5">
          {items.map(({ href, label, icon: Icon }) => {
            const active = isActivePath(pathname, href)
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(tabClass, active ? 'font-medium text-blue-700' : 'text-slate-600')}
                >
                  <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                  {label}
                </Link>
              </li>
            )
          })}
          <li>
            <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
              <DialogPrimitive.Trigger
                className={cn(tabClass, inPrimary ? 'text-slate-600' : 'font-medium text-blue-700')}
              >
                <Menu className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                Mais
              </DialogPrimitive.Trigger>
              <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-[rgb(8_14_28)]/50 backdrop-blur-sm lg:hidden" />
                <DialogPrimitive.Content
                  aria-describedby={undefined}
                  className="fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-3xl border-t border-slate-200 bg-white px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 outline-none lg:hidden"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <DialogPrimitive.Title className="px-3 text-base font-semibold text-slate-900">
                      Menu
                    </DialogPrimitive.Title>
                    <DialogPrimitive.Close
                      aria-label="Fechar menu"
                      className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    >
                      <X className="h-5 w-5" aria-hidden="true" />
                    </DialogPrimitive.Close>
                  </div>
                  <DashboardNav role={role} label="Todas as seções" onNavigate={() => setOpen(false)} />
                  <div className="mt-5 border-t border-slate-200 pt-4">
                    <AccountPanel role={role} name={name} showTheme onNavigate={() => setOpen(false)} />
                  </div>
                </DialogPrimitive.Content>
              </DialogPrimitive.Portal>
            </DialogPrimitive.Root>
          </li>
        </ul>
      </nav>
    </div>
  )
}
