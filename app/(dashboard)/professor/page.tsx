import type { Route } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { addDays, addMonths, format, parseISO, startOfWeek } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import FinanceDash from '@/components/dashboard/FinanceDash'
import Hero, { HeroStats } from '@/components/dashboard/Hero'
import NotificationFeed from '@/components/dashboard/NotificationFeed'
import ReschedulingRequestsList from '@/components/dashboard/ReschedulingRequestsList'
import Section, { SectionEmpty } from '@/components/dashboard/Section'
import TranscriptImportReminder from '@/components/dashboard/TranscriptImportReminder'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  SAO_PAULO_TIME_ZONE,
  parseDateOnly,
  saoPauloDayRange,
  saoPauloMonthEnd,
  saoPauloMonthStart,
  toSaoPauloDateString,
  todayInSaoPaulo,
} from '@/lib/dates'
import {
  type AttentionCandidate,
  buildAttentionCandidate,
  buildProfessorNotifications,
  type FeedItem,
  type RenewalCandidate,
  buildRenewalCandidate,
} from '@/lib/insights'
import { withEffectivePaymentStatus } from '@/lib/payments'
import { createServiceClient } from '@/lib/supabase/server'
import { isAwaitingCompletion } from '@/lib/lesson-reschedule'
import { getSession } from '@/lib/supabase/session'
import { cn, formatCurrency, formatDateTime } from '@/lib/utils'
import type {
  ActivityLogSummary,
  MonthlyRescheduleSummary,
  PaymentWithEffectiveStatus,
  ProfessorContractSummary,
  ProfessorLessonScheduleItem,
  ProfessorRescheduleRequest,
} from '@/lib/dashboard-types'

export const dynamic = 'force-dynamic'

const lessonTime = new Intl.DateTimeFormat('pt-BR', {
  timeZone: SAO_PAULO_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
})

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const LESSON_STATUS: Record<string, { label: string; variant: 'secondary' | 'success' | 'warning' | 'destructive' }> = {
  dada: { label: 'Concluída', variant: 'success' },
  falta: { label: 'Falta', variant: 'destructive' },
  cancelada: { label: 'Cancelada', variant: 'secondary' },
  remarcada: { label: 'Remarcada', variant: 'secondary' },
  pendente_remarcacao: { label: 'Remarcação pedida', variant: 'warning' },
  pendente_remarcacao_rejeitada: { label: 'Remarcação recusada', variant: 'warning' },
}

interface PageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export default async function ProfessorDashboard({ searchParams }: PageProps) {
  const resolvedParams = await searchParams
  const { supabase, user, profile } = await getSession()
  if (!user) redirect('/login')
  if (profile?.role !== 'professor') redirect('/aluno')
  const serviceSupabase = await createServiceClient()

  // Saudação dinâmica (nome real do professor + hora de São Paulo)
  const firstName = profile?.full_name?.trim().split(/\s+/)[0] || 'Professor'
  const saoPauloHour = Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Sao_Paulo',
      hour: 'numeric',
      hour12: false,
    }).format(new Date())
  )
  const greeting = saoPauloHour < 12 ? 'Bom dia' : saoPauloHour < 18 ? 'Boa tarde' : 'Boa noite'

  // Week and day come as YYYY-MM-DD; every bound is a São Paulo calendar day.
  const dateParam = (value: string | string[] | undefined) =>
    typeof value === 'string' && parseDateOnly(value) ? value.slice(0, 10) : null
  const todayKey = todayInSaoPaulo()
  const weekStart = startOfWeek(parseISO(dateParam(resolvedParams.week) ?? todayKey), { weekStartsOn: 1 })
  const dayKeys = Array.from({ length: 7 }, (_, i) => format(addDays(weekStart, i), 'yyyy-MM-dd'))
  const requestedDay = dateParam(resolvedParams.dia)
  const selectedKey =
    requestedDay && dayKeys.includes(requestedDay)
      ? requestedDay
      : dayKeys.includes(todayKey)
        ? todayKey
        : dayKeys[0]
  const { start: weekStartISO, end: weekEndISO } = saoPauloDayRange(dayKeys[0], dayKeys[6])

  const prevWeek = format(addDays(weekStart, -7), 'yyyy-MM-dd')
  const nextWeek = format(addDays(weekStart, 7), 'yyyy-MM-dd')

  const today = new Date()

  // None of these reads needs another one's result: ask for all of them at once.
  const [
    { data: aulasSemana },
    { data: allPayments },
    { data: alunosAtivos },
    { data: rawSolicitacoes },
    { data: remarcacoesMes },
    { data: recentActivity },
    { data: openPastLessons },
  ] = await Promise.all([
    // The whole week, only for active contracts
    supabase
      .from('aulas')
      .select('id, status, data_hora, duracao_minutos, meet_link, contratos!inner(status, profiles(full_name))')
      .eq('contratos.status', 'ativo')
      .gte('data_hora', weekStartISO)
      .lte('data_hora', weekEndISO)
      .order('data_hora'),
    // Only the columns used here: each row also holds a Pix QR code image.
    supabase
      .from('pagamentos')
      .select('id, contrato_id, valor, status, data_vencimento, data_pagamento, mercadopago_status')
      .in('status', ['pago', 'pendente', 'atrasado'])
      .order('data_vencimento', { ascending: false }),
    supabase
      .from('contratos')
      .select('*, profiles(full_name, email, birth_date, nivel, streak_count, last_activity_date), planos(freq_semana, remarca_max_mes), pagamentos(status, parcela_num, valor, data_vencimento)')
      .eq('status', 'ativo')
      .order('created_at', { ascending: false }),
    supabase
      .from('aulas')
      .select('id, status, data_hora, data_hora_solicitada, contratos!inner(aluno_id, profiles(full_name))')
      .eq('status', 'pendente_remarcacao'),
    serviceSupabase
      .from('remarcacoes_mes')
      .select('aluno_id, quantidade')
      .gte('mes', saoPauloMonthStart(today))
      .lte('mes', saoPauloMonthEnd(today)),
    serviceSupabase
      .from('activity_logs')
      .select('id, title, description, severity, target_user_id, created_at')
      .order('created_at', { ascending: false })
      .limit(20),
    // Same scope as the Aulas page, where the notice leads.
    supabase
      .from('aulas')
      .select('status, data_hora, duracao_minutos, contratos!inner(status)')
      .eq('contratos.status', 'ativo')
      .in('status', ['agendada', 'confirmada'])
      .lte('data_hora', today.toISOString()),
  ])

  const lessonSchedule = (aulasSemana as unknown as ProfessorLessonScheduleItem[] | null | undefined) || []
  const lessonsByDay = new Map<string, ProfessorLessonScheduleItem[]>(dayKeys.map((key) => [key, []]))
  for (const lesson of lessonSchedule) lessonsByDay.get(toSaoPauloDateString(lesson.data_hora))?.push(lesson)
  const selectedLessons = lessonsByDay.get(selectedKey) ?? []
  const inactive = ['cancelada', 'remarcada']
  const countLessons = (key: string) =>
    (lessonsByDay.get(key) ?? []).filter((lesson) => !inactive.includes(lesson.status)).length

  const allPaymentsWithStatus: PaymentWithEffectiveStatus[] = (
    (allPayments as unknown as PaymentWithEffectiveStatus[] | null | undefined) || []
  ).map((payment) => withEffectivePaymentStatus(payment))

  const pagamentosPagos = allPaymentsWithStatus.filter((payment) => payment.effectiveStatus === 'pago')
  const pagamentosAtrasados = allPaymentsWithStatus.filter((payment) => payment.effectiveStatus === 'atrasado')

  // Calculate monthly total (collected)
  const paidMonthStart = saoPauloMonthStart(today)
  const totalArrecadadoMes = pagamentosPagos
    .filter((payment) => payment.data_pagamento && payment.data_pagamento.slice(0, 10) >= paidMonthStart)
    .reduce((acc, payment) => acc + Number(payment.valor || 0), 0)

  const activeContracts = (alunosAtivos as ProfessorContractSummary[] | null | undefined) || []
  const solicitacoesRemarcacao = ((rawSolicitacoes as unknown as ProfessorRescheduleRequest[] | null | undefined) || []).sort((a, b) => {
    // Priority: with date first
    if (a.data_hora_solicitada && !b.data_hora_solicitada) return -1
    if (!a.data_hora_solicitada && b.data_hora_solicitada) return 1
    // Then by date
    if (a.data_hora_solicitada && b.data_hora_solicitada) {
      return new Date(a.data_hora_solicitada).getTime() - new Date(b.data_hora_solicitada).getTime()
    }
    return 0
  }) || []

  // --- FINANCE DATA CALCULATION ---
  const mrr = activeContracts.reduce((acc, contrato) => {
    const activePayment = contrato.pagamentos?.find((payment) => payment.status !== 'pago') || contrato.pagamentos?.[0]
    return acc + Number(activePayment?.valor || 0)
  }, 0) || 0

  const pendenteTotal = allPaymentsWithStatus
    .filter((payment) => payment.effectiveStatus === 'pendente' || payment.effectiveStatus === 'atrasado')
    .reduce((acc, payment) => acc + Number(payment.valor || 0), 0) || 0

  const projectionData = Array.from({ length: 6 }, (_, i) => {
    const targetMonth = addMonths(today, i)
    const targetMonthStr = format(targetMonth, 'yyyy-MM')
    
    // Sum all payments (paid or pending) scheduled for this month
    const monthValue = allPaymentsWithStatus
      .filter((payment) => payment.data_vencimento?.startsWith(targetMonthStr))
      .reduce((acc, payment) => acc + Number(payment.valor || 0), 0) || 0

    return {
      month: format(targetMonth, 'MMM', { locale: ptBR }),
      value: monthValue
    }
  })

  const remarcacoesByAluno = new Map(
    ((remarcacoesMes as MonthlyRescheduleSummary[] | null | undefined) || []).map((item) => [item.aluno_id, item.quantidade])
  )

  const renewalCandidates = activeContracts
    .map((contrato) => buildRenewalCandidate(contrato))
    .filter((candidate): candidate is RenewalCandidate => Boolean(candidate))
    .sort((a, b) => a.daysRemaining - b.daysRemaining)

  const attentionCandidates = activeContracts
    .map((contrato) =>
      buildAttentionCandidate(contrato, {
        remarcacoesNoMes: remarcacoesByAluno.get(contrato.aluno_id) || 0,
      })
    )
    .filter((candidate): candidate is AttentionCandidate => Boolean(candidate))
    .sort((a, b) => b.score - a.score)

  const professorNotifications = buildProfessorNotifications({
    pendingReschedules: solicitacoesRemarcacao.length,
    lessonsAwaitingCompletion: (openPastLessons ?? []).filter((lesson) => isAwaitingCompletion(lesson, today)).length,
    overduePayments: pagamentosAtrasados.length,
    renewalsSoon: renewalCandidates,
    attentionStudents: attentionCandidates,
    recentActivityCount: recentActivity?.length || 0,
  })

  const activityItems: FeedItem[] = (((recentActivity as ActivityLogSummary[] | null | undefined) || []).map((entry) => ({
    id: `activity-${entry.id}`,
    title: entry.title,
    description: entry.description,
    severity: entry.severity === 'warning' || entry.severity === 'success' ? entry.severity : 'info',
    meta: formatDateTime(entry.created_at),
    href: entry.target_user_id ? `/professor/alunos/${entry.target_user_id}` : '/professor',
    actionLabel: 'Abrir',
  })))

  // Renewals, students at risk and recent activity have their own lists further down.
  const openTasks = professorNotifications.filter((item) =>
    ['pending-reschedules', 'lessons-awaiting-completion', 'overdue-payments'].includes(item.id)
  )
  const financeAlerts = activeContracts.flatMap((contrato) => {
    const overdue = contrato.pagamentos?.some(
      (payment) => withEffectivePaymentStatus(payment).effectiveStatus === 'atrasado'
    )
    return overdue || contrato.status_financeiro === 'pendente' ? [{ contrato, overdue: Boolean(overdue) }] : []
  })
  const selectedLabel =
    selectedKey === todayKey
      ? 'Aulas de hoje'
      : `Aulas de ${format(parseISO(selectedKey), "EEEE, d 'de' MMMM", { locale: ptBR })}`
  const todayCount = dayKeys.includes(todayKey) ? countLessons(todayKey) : null
  const nextLesson =
    todayCount === null
      ? null
      : (lessonSchedule.find(
          (lesson) =>
            ['agendada', 'confirmada'].includes(lesson.status) &&
            new Date(lesson.data_hora).getTime() + (lesson.duracao_minutos || 45) * 60_000 > today.getTime()
        ) ?? null)
  const iconLink =
    'flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500'

  return (
    <div className="space-y-6">
      <Hero
        title={`${greeting}, ${firstName}`}
        description={`${capitalize(format(parseISO(todayKey), "EEEE, d 'de' MMMM", { locale: ptBR }))}.${
          todayCount === null
            ? ''
            : todayCount === 0
              ? ' Nenhuma aula hoje.'
              : ` ${todayCount} aula${todayCount === 1 ? '' : 's'} hoje.`
        }`}
        action={
          <Button
            asChild
            variant="outline"
            className="border-[rgb(255_255_255/0.2)] bg-transparent hover:bg-[rgb(255_255_255/0.08)]"
          >
            <Link href="/professor/alunos/novo">Novo aluno</Link>
          </Button>
        }
        aside={
          nextLesson ? (
            <div className="glass-tile flex items-center gap-5 px-5 py-4 md:min-w-80">
              <p className="text-3xl font-semibold tabular-nums tracking-tight text-slate-900">
                {lessonTime.format(new Date(nextLesson.data_hora))}
              </p>
              <div className="min-w-0 flex-1">
                <h2 className="text-xs text-slate-700">
                  Próxima aula,{' '}
                  {toSaoPauloDateString(nextLesson.data_hora) === todayKey
                    ? 'hoje'
                    : format(parseISO(toSaoPauloDateString(nextLesson.data_hora)), 'EEEE', { locale: ptBR })}
                </h2>
                <p className="truncate text-sm font-medium text-slate-900">
                  {nextLesson.contratos?.profiles?.full_name || 'Aluno'}
                </p>
              </div>
              {nextLesson.meet_link ? (
                <Button asChild size="sm">
                  <a href={nextLesson.meet_link} target="_blank" rel="noopener noreferrer">
                    Entrar<span className="sr-only"> na próxima aula</span>
                  </a>
                </Button>
              ) : null}
            </div>
          ) : null
        }
      >
        <HeroStats
          items={[
            { label: 'Alunos ativos', value: activeContracts.length },
            {
              label: todayCount === null ? 'Aulas na semana escolhida' : 'Aulas nesta semana',
              value: dayKeys.reduce((total, key) => total + countLessons(key), 0),
            },
            { label: 'Remarcações para analisar', value: solicitacoesRemarcacao.length },
            {
              label: 'Pagamentos em atraso',
              value: formatCurrency(pagamentosAtrasados.reduce((total, item) => total + Number(item.valor || 0), 0)),
            },
          ]}
        />
      </Hero>

      <section aria-label="Semana" className="space-y-6">
        <div className="surface overflow-hidden">
          <div className="flex min-h-13 items-center justify-between gap-4 border-b border-slate-200 bg-slate-50 px-5 py-2">
            <h2 className="text-sm font-semibold text-slate-900">
              {format(parseISO(dayKeys[0]), "d 'de' MMM", { locale: ptBR })} a{' '}
              {format(parseISO(dayKeys[6]), "d 'de' MMM", { locale: ptBR })}
            </h2>
            <div className="flex items-center gap-1">
              <Link href={`/professor?week=${prevWeek}` as Route} aria-label="Semana anterior" className={iconLink}>
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/professor"
                className="flex h-9 items-center rounded-lg px-3 text-sm text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                Hoje
              </Link>
              <Link href={`/professor?week=${nextWeek}` as Route} aria-label="Próxima semana" className={iconLink}>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <ul className="grid grid-cols-7 gap-1 p-2">
            {dayKeys.map((key) => {
              const selected = key === selectedKey
              const count = countLessons(key)
              return (
                <li key={key}>
                  <Link
                    href={`/professor?week=${dayKeys[0]}&dia=${key}` as Route}
                    scroll={false}
                    aria-current={selected ? 'date' : undefined}
                    aria-label={`${format(parseISO(key), "EEEE, d 'de' MMMM", { locale: ptBR })}, ${count} aula${count === 1 ? '' : 's'}`}
                    className={cn(
                      'flex h-full flex-col gap-0.5 rounded-xl px-1 py-3 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 sm:px-4 sm:text-left',
                      selected ? 'lms-gradient text-white' : 'text-slate-600 hover:bg-slate-100'
                    )}
                  >
                    <span className="text-xs">
                      <span className="sm:hidden">{format(parseISO(key), 'EEEEEE', { locale: ptBR })}</span>
                      <span className="hidden sm:inline">{format(parseISO(key), 'EEE', { locale: ptBR })}</span>{' '}
                      <span className={cn('block sm:inline', key === todayKey && 'font-semibold')}>{key.slice(8)}</span>
                    </span>
                    <span className={cn('text-sm font-medium', selected ? 'text-white' : 'text-slate-900')}>
                      {count}
                      <span className="hidden sm:inline"> aula{count === 1 ? '' : 's'}</span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <div className="space-y-6">
            <Section title={selectedLabel} action={{ href: '/professor/calendario', label: 'Ver calendário' }}>
              {selectedLessons.length === 0 ? (
                <SectionEmpty>Nenhuma aula neste dia.</SectionEmpty>
              ) : (
                <ul>
                  {selectedLessons.map((aula) => {
                    const status = LESSON_STATUS[aula.status]
                    return (
                      <li key={aula.id} className="flex min-h-16 items-center gap-4 border-t border-slate-200 py-3">
                        <span className="w-12 shrink-0 text-sm tabular-nums text-slate-600">
                          {lessonTime.format(new Date(aula.data_hora))}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-slate-900">
                            {aula.contratos?.profiles?.full_name || 'Aluno'}
                          </span>
                          <span className="block text-xs text-slate-500">{aula.duracao_minutos || 45} minutos</span>
                        </span>
                        {status ? (
                          <Badge variant={status.variant}>{status.label}</Badge>
                        ) : aula.meet_link ? (
                          <Button asChild size="sm" variant="outline">
                            <a href={aula.meet_link} target="_blank" rel="noopener noreferrer">
                              Entrar
                              <span className="sr-only"> na aula de {aula.contratos?.profiles?.full_name}</span>
                            </a>
                          </Button>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
              )}
            </Section>
            <TranscriptImportReminder />
          </div>

          <NotificationFeed title="Precisa de você" items={openTasks} emptyMessage="Nada pendente por enquanto." />
        </div>
      </section>

      {solicitacoesRemarcacao.length > 0 ? (
        <ReschedulingRequestsList initialSolicitacoes={solicitacoesRemarcacao} />
      ) : null}

      <FinanceDash
        mrr={mrr}
        arrecadadoMes={totalArrecadadoMes}
        pendenteTotal={pendenteTotal}
        projectionData={projectionData}
      />

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Section title="Pendências financeiras" action={{ href: '/professor/pagamentos', label: 'Ver financeiro' }}>
          {financeAlerts.length === 0 ? (
            <SectionEmpty>Todos os alunos ativos estão em dia.</SectionEmpty>
          ) : (
            <ul>
              {financeAlerts.map(({ contrato, overdue }) => (
                <PersonRow
                  key={contrato.id}
                  href={`/professor/alunos/${contrato.aluno_id}`}
                  name={contrato.profiles?.full_name}
                  detail={`${contrato.aulas_restantes} aulas restantes`}
                  badge={
                    <Badge variant={overdue ? 'destructive' : 'warning'}>
                      {overdue ? 'Pagamento atrasado' : 'Sem pagamento'}
                    </Badge>
                  }
                />
              ))}
            </ul>
          )}
        </Section>

        <Section title="Renovações próximas" action={{ href: '/professor/alunos', label: 'Ver alunos' }}>
          {renewalCandidates.length === 0 ? (
            <SectionEmpty>Nenhum contrato termina nos próximos 30 dias.</SectionEmpty>
          ) : (
            <ul>
              {renewalCandidates.slice(0, 5).map((candidate) => (
                <PersonRow
                  key={candidate.contractId}
                  href={`/professor/alunos/${candidate.studentId}`}
                  name={candidate.studentName}
                  detail={`${candidate.progressPct}% do contrato concluído`}
                  badge={
                    <Badge variant={candidate.daysRemaining <= 14 ? 'warning' : 'secondary'}>
                      {candidate.daysRemaining === 0
                        ? 'Termina hoje'
                        : `${candidate.daysRemaining} dia${candidate.daysRemaining === 1 ? '' : 's'}`}
                    </Badge>
                  }
                />
              ))}
            </ul>
          )}
        </Section>

        <Section title="Alunos que pedem atenção">
          {attentionCandidates.length === 0 ? (
            <SectionEmpty>Nenhum aluno com sinal de risco hoje.</SectionEmpty>
          ) : (
            <ul>
              {attentionCandidates.slice(0, 5).map((candidate) => (
                <PersonRow
                  key={candidate.contractId}
                  href={`/professor/alunos/${candidate.studentId}`}
                  name={candidate.studentName}
                  detail={capitalize(candidate.reasons.join(', '))}
                />
              ))}
            </ul>
          )}
        </Section>

        <NotificationFeed
          id="feed-atividade"
          title="Atividade recente"
          items={activityItems}
          emptyMessage="Sem movimentações recentes."
        />
      </div>
    </div>
  )
}

function PersonRow({
  href,
  name,
  detail,
  badge,
}: {
  href: string
  name?: string | null
  detail: string
  badge?: React.ReactNode
}) {
  return (
    <li className="border-t border-slate-200">
      <Link
        href={href as Route}
        className="-mx-2 flex min-h-14 items-center justify-between gap-4 rounded-lg px-2 py-3 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-slate-900">{name || 'Aluno'}</span>
          <span className="block text-sm text-slate-600">{detail}</span>
        </span>
        {badge}
      </Link>
    </li>
  )
}
