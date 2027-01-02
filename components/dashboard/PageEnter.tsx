'use client'

import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'

/** Replays the short entrance of a screen whenever the address changes. */
export default function PageEnter({ children }: { children: ReactNode }) {
  const pathname = usePathname()

  return (
    <div key={pathname} className="page-enter">
      {children}
    </div>
  )
}
