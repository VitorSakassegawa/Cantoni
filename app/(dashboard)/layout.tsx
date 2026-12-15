import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import AccountPanel from '@/components/dashboard/AccountPanel'
import DashboardNav from '@/components/dashboard/DashboardNav'
import MobileTabBar from '@/components/dashboard/MobileTabBar'
import type { DashboardRole } from '@/components/dashboard/nav-config'
import OfflineStatusBar from '@/components/pwa/OfflineStatusBar'
import PwaInstallPrompt from '@/components/pwa/PwaInstallPrompt'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('role, full_name').eq('id', user.id).single()

  const role: DashboardRole = profile?.role === 'professor' ? 'professor' : 'aluno'
  const roleLabel = role === 'professor' ? 'Professor' : 'Aluno'
  const wordmark = (
    <Link
      href={role === 'professor' ? '/professor' : '/aluno'}
      className="inline-flex items-baseline gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
    >
      <span className="text-xl font-semibold tracking-tight text-slate-900">Cantoni</span>
      <span className="text-xs text-slate-500">{roleLabel}</span>
    </Link>
  )

  return (
    <div className="relative min-h-screen lg:flex">
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>

      <div className="border-b border-slate-200 bg-white px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] sm:px-6 lg:hidden">
        {wordmark}
      </div>

      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="px-6 pb-5 pt-6">{wordmark}</div>
        <DashboardNav role={role} className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pb-4" />
        <div className="border-t border-slate-200 p-3">
          <AccountPanel role={role} name={profile?.full_name} />
        </div>
      </aside>

      <main id="conteudo" tabIndex={-1} className="min-w-0 flex-1 overflow-x-hidden outline-none">
        <div className="mx-auto min-w-0 max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-10">
          <OfflineStatusBar />
          <PwaInstallPrompt />
          {children}
        </div>
      </main>

      <MobileTabBar role={role} name={profile?.full_name} />
    </div>
  )
}
