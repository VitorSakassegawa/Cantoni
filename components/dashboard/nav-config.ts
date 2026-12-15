import type { Route } from 'next'
import {
  BookOpen,
  Calendar,
  Clock3,
  CreditCard,
  FileText,
  Gauge,
  House,
  Layers,
  ListChecks,
  Mail,
  MonitorPlay,
  Tag,
  TrendingUp,
  Users,
  type LucideIcon,
} from 'lucide-react'

export type DashboardRole = 'professor' | 'aluno'
export type NavItem = { href: Route; label: string; icon: LucideIcon }
export type NavGroup = { label?: string; items: NavItem[] }

const PROFESSOR: NavGroup[] = [
  { items: [{ href: '/professor', label: 'Início', icon: House }] },
  {
    label: 'Ensino',
    items: [
      { href: '/professor/alunos', label: 'Alunos', icon: Users },
      { href: '/professor/aulas', label: 'Aulas', icon: BookOpen },
      { href: '/professor/calendario', label: 'Calendário', icon: Calendar },
      { href: '/professor/atividades', label: 'Atividades', icon: ListChecks },
      { href: '/professor/painel', label: 'Painel ao vivo', icon: MonitorPlay },
      { href: '/professor/nivelamento', label: 'Nivelamento', icon: Gauge },
    ],
  },
  {
    label: 'Gestão',
    items: [
      { href: '/professor/pagamentos', label: 'Financeiro', icon: CreditCard },
      { href: '/professor/precos', label: 'Planos e preços', icon: Tag },
    ],
  },
  {
    label: 'Sistema',
    items: [
      { href: '/professor/cron', label: 'Rotinas', icon: Clock3 },
      { href: '/professor/email-preview', label: 'E-mails', icon: Mail },
    ],
  },
]

const ALUNO: NavGroup[] = [
  { items: [{ href: '/aluno', label: 'Início', icon: House }] },
  {
    label: 'Estudo',
    items: [
      { href: '/aluno/aulas', label: 'Aulas', icon: BookOpen },
      { href: '/aluno/atividades', label: 'Atividades', icon: ListChecks },
      { href: '/aluno/flashcards', label: 'Flashcards', icon: Layers },
      { href: '/aluno/painel', label: 'Painel ao vivo', icon: MonitorPlay },
      { href: '/aluno/calendario', label: 'Calendário', icon: Calendar },
    ],
  },
  {
    label: 'Progresso',
    items: [
      { href: '/aluno/jornada', label: 'Jornada', icon: TrendingUp },
      { href: '/aluno/nivelamento', label: 'Nivelamento', icon: Gauge },
    ],
  },
  {
    label: 'Conta',
    items: [
      { href: '/aluno/pagamentos', label: 'Financeiro', icon: CreditCard },
      { href: '/aluno/documentos', label: 'Documentos', icon: FileText },
    ],
  },
]

/** The four destinations of the phone bar; everything else sits behind "Mais". */
const MOBILE_PRIMARY: Record<DashboardRole, string[]> = {
  professor: ['/professor', '/professor/alunos', '/professor/aulas', '/professor/pagamentos'],
  aluno: ['/aluno', '/aluno/aulas', '/aluno/atividades', '/aluno/flashcards'],
}

export function navGroups(role: DashboardRole) {
  return role === 'professor' ? PROFESSOR : ALUNO
}

export function mobilePrimaryItems(role: DashboardRole) {
  const items = navGroups(role).flatMap((group) => group.items)
  return MOBILE_PRIMARY[role].flatMap((href) => items.find((item) => item.href === href) ?? [])
}

export function isActivePath(pathname: string, href: string) {
  if (href === '/aluno' || href === '/professor') return pathname === href
  return pathname === href || pathname.startsWith(`${href}/`)
}
