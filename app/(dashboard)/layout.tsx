import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/supabase/session'
import AccountPanel from '@/components/dashboard/AccountPanel'
import DashboardNav from '@/components/dashboard/DashboardNav'
import { BRAND_TAGLINE, BrandLogo, BrandSymbol } from '@/components/dashboard/Brand'
import MobileTabBar from '@/components/dashboard/MobileTabBar'
import PageEnter from '@/components/dashboard/PageEnter'
import TopBar from '@/components/dashboard/TopBar'
import type { DashboardRole } from '@/components/dashboard/nav-config'
import OfflineStatusBar from '@/components/pwa/OfflineStatusBar'
import PwaInstallPrompt from '@/components/pwa/PwaInstallPrompt'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await getSession()
  if (!user) redirect('/login')

  const role: DashboardRole = profile?.role === 'professor' ? 'professor' : 'aluno'
  const home = role === 'professor' ? '/professor' : '/aluno'
  const homeLabel = 'Cantoni English School, ir para o início'
  const focusRing = 'rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500'

  return (
    <div className="relative min-h-screen lg:flex">
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>

      <div className="glass-bar sticky top-0 z-20 border-b px-4 pb-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] sm:px-6 lg:hidden">
        <Link href={home} aria-label={homeLabel} className={`inline-flex items-center gap-3 ${focusRing}`}>
          <BrandSymbol />
          <span className="min-w-0">
            <span className="block text-sm font-semibold leading-tight text-slate-900">Cantoni English School</span>
            <span className="block text-xs text-slate-600">{BRAND_TAGLINE}</span>
          </span>
        </Link>
      </div>

      {/* Always navy: `dark` gives its text and controls the light-on-dark palette. */}
      <aside className="dark brand-side sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r lg:flex">
        <div className="px-6 pb-5 pt-6">
          <Link href={home} aria-label={homeLabel} className={`flex flex-col items-center gap-3 ${focusRing}`}>
            <BrandLogo onNavy className="w-20" />
            <span className="text-center text-xs font-medium text-slate-600">{BRAND_TAGLINE}</span>
          </Link>
        </div>
        <DashboardNav
          role={role}
          className="custom-scrollbar min-h-0 flex-1 overflow-y-auto border-t border-[rgb(255_255_255/0.1)] px-3 py-4"
        />
        <div className="border-t border-[rgb(255_255_255/0.1)] p-3">
          <AccountPanel role={role} name={profile?.full_name} />
        </div>
      </aside>

      <main id="conteudo" tabIndex={-1} className="min-w-0 flex-1 overflow-x-clip outline-none">
        <TopBar role={role} />
        <div className="mx-auto min-w-0 max-w-6xl px-4 pb-28 pt-5 sm:px-6 lg:px-10 lg:pb-14 lg:pt-8">
          <OfflineStatusBar />
          <PwaInstallPrompt />
          <PageEnter>{children}</PageEnter>
        </div>
      </main>

      <MobileTabBar role={role} name={profile?.full_name} />
    </div>
  )
}
