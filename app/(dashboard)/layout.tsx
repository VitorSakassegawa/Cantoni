import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import {
  LogOut,
  BookOpen,
  Users,
  LayoutDashboard,
  CreditCard,
  User,
  Calendar,
  Mail,
  Sparkles,
  FileText,
  Flame,
  Target,
  Clock3,
  Tag,
  MonitorPlay,
  ListChecks,
} from 'lucide-react'
import { Logo } from '@/components/dashboard/Logo'
import DesktopDashboardNav from '@/components/dashboard/DesktopDashboardNav'
import MobileDashboardNav from '@/components/dashboard/MobileDashboardNav'
import OfflineStatusBar from '@/components/pwa/OfflineStatusBar'
import PwaInstallPrompt from '@/components/pwa/PwaInstallPrompt'
import ThemeToggle from '@/components/theme/ThemeToggle'

type NavItem = {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  iconKey: string
}

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('role, full_name').eq('id', user.id).single()

  const isProfessor = profile?.role === 'professor'
  const basePath = isProfessor ? '/professor' : '/aluno'
  const navItems: NavItem[] = isProfessor
    ? [
        { href: basePath, label: 'Início', icon: LayoutDashboard, iconKey: 'dashboard' },
        { href: '/professor/pagamentos', label: 'Financeiro', icon: CreditCard, iconKey: 'financeiro' },
        { href: '/professor/precos', label: 'Planos & Investimento', icon: Tag, iconKey: 'precos' },
        { href: '/professor/alunos', label: 'Alunos', icon: Users, iconKey: 'alunos' },
        { href: '/professor/aulas', label: 'Aulas', icon: BookOpen, iconKey: 'aulas' },
        { href: '/professor/nivelamento', label: 'Nivelamento', icon: Sparkles, iconKey: 'nivelamento' },
        { href: '/professor/painel', label: 'Painel ao vivo', icon: MonitorPlay, iconKey: 'painel' },
        { href: '/professor/atividades', label: 'Atividades', icon: ListChecks, iconKey: 'atividades' },
        { href: '/professor/calendario', label: 'Calendário', icon: Calendar, iconKey: 'calendario' },
        { href: '/professor/cron', label: 'Rotinas', icon: Clock3, iconKey: 'cron' },
        { href: '/professor/email-preview', label: 'E-mails', icon: Mail, iconKey: 'emails' },
        { href: '/professor/perfil', label: 'Meu Perfil', icon: User, iconKey: 'perfil' },
      ]
    : [
        { href: basePath, label: 'Início', icon: LayoutDashboard, iconKey: 'dashboard' },
        { href: '/aluno/pagamentos', label: 'Financeiro', icon: CreditCard, iconKey: 'financeiro' },
        { href: '/aluno/aulas', label: 'Aulas', icon: BookOpen, iconKey: 'aulas' },
        { href: '/aluno/jornada', label: 'Jornada', icon: Flame, iconKey: 'jornada' },
        { href: '/aluno/painel', label: 'Painel ao vivo', icon: MonitorPlay, iconKey: 'painel' },
        { href: '/aluno/atividades', label: 'Atividades', icon: ListChecks, iconKey: 'atividades' },
        { href: '/aluno/nivelamento', label: 'Nivelamento', icon: Target, iconKey: 'target' },
        { href: '/aluno/calendario', label: 'Calendário', icon: Calendar, iconKey: 'calendario' },
        { href: '/aluno/documentos', label: 'Documentos', icon: FileText, iconKey: 'documentos' },
        { href: '/aluno/perfil', label: 'Meu Perfil', icon: User, iconKey: 'perfil' },
      ]

  return (
    <div className="app-bg-decor relative min-h-screen overflow-x-hidden bg-[var(--background)] lg:flex">
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>

      <div className="sticky top-0 z-30 overflow-x-hidden border-b border-white/40 bg-white/70 px-4 py-4 shadow-lg shadow-blue-900/5 backdrop-blur-2xl lg:hidden">
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white shadow-sm">
              <Logo src="/logo-cantoni.svg" fallbackAvatar="C" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-black tracking-tight text-slate-900" title={profile?.full_name ?? undefined}>
                <span className="sm:hidden">{profile?.full_name?.trim().split(/\s+/)[0]}</span>
                <span className="hidden sm:inline">{profile?.full_name}</span>
              </p>
              <p className="text-xs font-black uppercase tracking-widest text-blue-500">
                {isProfessor ? 'Professor' : 'Aluno'}
              </p>
            </div>
          </div>

          <ThemeToggle className="shrink-0" />

          <form action="/api/auth/signout" method="POST">
            <button
              type="submit"
              aria-label="Sair"
              className="inline-flex min-h-11 items-center gap-2 rounded-2xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-black uppercase tracking-widest text-rose-600"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden min-[400px]:inline">Sair</span>
            </button>
          </form>
        </div>

        <MobileDashboardNav items={navItems.map(({ href, label, iconKey }) => ({ href, label, icon: iconKey }))} />
      </div>

      <aside className="z-10 m-6 mr-0 hidden w-72 flex-col lg:flex lg:sticky lg:top-6 lg:self-start lg:h-[calc(100vh-3rem)]">
        <div className="glass-panel flex flex-1 flex-col overflow-hidden rounded-[2.5rem] border-white/30 shadow-2xl shadow-blue-900/10">
          <div className="p-8 pb-4">
            <div className="flex flex-col items-center space-y-4 text-center">
              <div className="flex w-full items-center justify-center px-4">
                <Logo src="/logo-cantoni.svg" fallbackAvatar="C" />
              </div>
              <p className="max-w-[140px] text-xs font-black uppercase leading-tight tracking-[0.2em] text-blue-600">
                Portal acadêmico
              </p>
            </div>
          </div>

          <DesktopDashboardNav items={navItems.map(({ href, label, iconKey }) => ({ href, label, icon: iconKey }))} />

          <div className="mt-auto border-t border-white/20 bg-white/10 p-6">
            <div className="mb-6 flex items-center gap-3 rounded-2xl border border-white/40 bg-white/30 p-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 font-bold text-white shadow-lg">
                {profile?.full_name?.charAt(0)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-black tracking-tight text-blue-900">{profile?.full_name}</p>
                <p className="text-[11px] font-black uppercase tracking-widest text-blue-600">
                  {isProfessor ? 'Professor' : 'Aluno'}
                </p>
              </div>
            </div>

            <div className="mb-4 flex items-center justify-between gap-3 px-1">
              <span className="text-[11px] font-black uppercase tracking-widest text-slate-400">Tema</span>
              <ThemeToggle />
            </div>

            <form action="/api/auth/signout" method="POST">
              <button
                type="submit"
                className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-xs font-bold uppercase tracking-widest text-red-500 transition-colors hover:bg-red-50 hover:text-red-600"
              >
                <LogOut className="h-4 w-4" />
                Desconectar
              </button>
            </form>
          </div>
        </div>
      </aside>

      <main id="conteudo" tabIndex={-1} className="min-w-0 flex-1 overflow-x-hidden outline-none">
        <div className="mobile-safe-bottom min-w-0 max-w-full px-4 py-4 sm:px-6 lg:p-8">
          <OfflineStatusBar />
          <PwaInstallPrompt />
          {children}
        </div>
      </main>
    </div>
  )
}
