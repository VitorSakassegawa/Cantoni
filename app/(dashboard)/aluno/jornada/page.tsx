import Section from '@/components/dashboard/Section'
import PageHeader from '@/components/dashboard/PageHeader'
import type { Route } from 'next'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'


import {
  buildJourneyAchievements,
  buildJourneyLevel,
  buildJourneyMissions,
  buildJourneyXpRules,
  buildPersonalBestWeek,
  type WeeklyPerformance,
} from '@/lib/gamification'

function startOfWeek(date: Date) {
  const next = new Date(date)
  const day = next.getDay()
  const diff = day === 0 ? -6 : 1 - day
  next.setDate(next.getDate() + diff)
  next.setHours(0, 0, 0, 0)
  return next
}

function endOfWeek(date: Date) {
  const next = startOfWeek(date)
  next.setDate(next.getDate() + 6)
  next.setHours(23, 59, 59, 999)
  return next
}

function formatWeekLabel(date: Date) {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(date)
}

export const dynamic = 'force-dynamic'

export default async function AlunoJornadaPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, full_name, streak_count, best_streak, last_activity_date')
    .eq('id', user.id)
    .single()

  if (profile?.role === 'professor') redirect('/professor')

  const { data: contratos } = await supabase
    .from('contratos')
    .select('id')
    .eq('aluno_id', user.id)
    .neq('status', 'cancelado')

  const contractIds = ((contratos || []) as Array<{ id: number }>).map((entry) => entry.id)
  const now = new Date().toISOString()
  const weekStart = startOfWeek(new Date())
  const weekEnd = endOfWeek(new Date())

  const [
    { count: dueFlashcardsCount },
    { count: totalFlashcardsCount },
    { count: pendingHomeworkCount },
    { count: completedHomeworkCount },
    { count: completedLessonsCount },
    { count: weeklyFlashcardsCount },
    { count: weeklyHomeworkCount },
    { count: weeklyLessonsCount },
  ] = await Promise.all([
    supabase
      .from('flashcards')
      .select('id', { count: 'exact', head: true })
      .eq('aluno_id', user.id)
      .lte('next_review', now),
    supabase.from('flashcards').select('id', { count: 'exact', head: true }).eq('aluno_id', user.id),
    supabase
      .from('aulas')
      .select('id', { count: 'exact', head: true })
      .in('contrato_id', contractIds.length > 0 ? contractIds : [-1])
      .eq('has_homework', true)
      .eq('homework_completed', false),
    supabase
      .from('aulas')
      .select('id', { count: 'exact', head: true })
      .in('contrato_id', contractIds.length > 0 ? contractIds : [-1])
      .eq('homework_completed', true),
    supabase
      .from('aulas')
      .select('id', { count: 'exact', head: true })
      .in('contrato_id', contractIds.length > 0 ? contractIds : [-1])
      .in('status', ['dada', 'finalizado']),
    supabase
      .from('flashcards')
      .select('id', { count: 'exact', head: true })
      .eq('aluno_id', user.id)
      .gte('created_at', weekStart.toISOString())
      .lte('created_at', weekEnd.toISOString()),
    supabase
      .from('aulas')
      .select('id', { count: 'exact', head: true })
      .in('contrato_id', contractIds.length > 0 ? contractIds : [-1])
      .eq('homework_completed', true)
      .gte('data_hora', weekStart.toISOString())
      .lte('data_hora', weekEnd.toISOString()),
    supabase
      .from('aulas')
      .select('id', { count: 'exact', head: true })
      .in('contrato_id', contractIds.length > 0 ? contractIds : [-1])
      .in('status', ['dada', 'finalizado'])
      .gte('data_hora', weekStart.toISOString())
      .lte('data_hora', weekEnd.toISOString()),
  ])

  const weeklyHistory: WeeklyPerformance[] = []
  for (let index = 0; index < 6; index += 1) {
    const baseDate = new Date()
    baseDate.setDate(baseDate.getDate() - index * 7)
    const start = startOfWeek(baseDate)
    const end = endOfWeek(baseDate)

    const [{ count: lessons }, { count: homework }, { count: flashcards }] = await Promise.all([
      supabase
        .from('aulas')
        .select('id', { count: 'exact', head: true })
        .in('contrato_id', contractIds.length > 0 ? contractIds : [-1])
        .in('status', ['dada', 'finalizado'])
        .gte('data_hora', start.toISOString())
        .lte('data_hora', end.toISOString()),
      supabase
        .from('aulas')
        .select('id', { count: 'exact', head: true })
        .in('contrato_id', contractIds.length > 0 ? contractIds : [-1])
        .eq('homework_completed', true)
        .gte('data_hora', start.toISOString())
        .lte('data_hora', end.toISOString()),
      supabase
        .from('flashcards')
        .select('id', { count: 'exact', head: true })
        .eq('aluno_id', user.id)
        .gte('created_at', start.toISOString())
        .lte('created_at', end.toISOString()),
    ])

    const score = (lessons || 0) * 25 + (homework || 0) * 18 + (flashcards || 0) * 4
    weeklyHistory.push({
      label: `${formatWeekLabel(start)} - ${formatWeekLabel(end)}`,
      score,
      lessons: lessons || 0,
      homework: homework || 0,
      flashcards: flashcards || 0,
    })
  }

  const snapshot = {
    streakCount: profile?.streak_count || 0,
    bestStreak: profile?.best_streak || 0,
    lastActivityDate: profile?.last_activity_date,
    flashcardsDue: dueFlashcardsCount || 0,
    totalFlashcards: totalFlashcardsCount || 0,
    pendingHomework: pendingHomeworkCount || 0,
    completedHomework: completedHomeworkCount || 0,
    completedLessons: completedLessonsCount || 0,
    weeklyLessons: weeklyLessonsCount || 0,
    weeklyHomework: weeklyHomeworkCount || 0,
    weeklyFlashcards: weeklyFlashcardsCount || 0,
    weeklyHistory,
  }

  const { weeklyMissions, streakSummary, streakRules } = buildJourneyMissions(snapshot)
  const achievements = buildJourneyAchievements(snapshot)
  const levelSummary = buildJourneyLevel(snapshot)
  const personalBest = buildPersonalBestWeek(snapshot)
  const xpRules = buildJourneyXpRules()
  const weeklyGoalCompleted = weeklyMissions.every((mission) => mission.status === 'done')
  const bar = (label: string, value: number) => (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, value)}
      className="h-1.5 overflow-hidden rounded-full bg-slate-200"
    >
      <div className="h-full rounded-full bg-blue-600" style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  )
  const achievementKind = (title: string) => title.replace(/\s*\d+$/, '')
  const visibleAchievements = achievements.all.filter(
    (item, index, all) =>
      item.unlocked ||
      all.findIndex((other) => !other.unlocked && achievementKind(other.title) === achievementKind(item.title)) === index
  )
  const days = (count: number) => `${count} dia${count === 1 ? '' : 's'}`
  const numbers = [
    { label: 'Sequência', value: days(snapshot.streakCount), detail: `Recorde: ${days(streakSummary.bestStreak)}` },
    { label: 'Aulas concluídas', value: snapshot.completedLessons, detail: 'Desde o início' },
    { label: 'Tarefas entregues', value: snapshot.completedHomework, detail: `${snapshot.pendingHomework} por fazer` },
    { label: 'Palavras no banco', value: snapshot.totalFlashcards, detail: `${snapshot.flashcardsDue} para revisar` },
  ]

  return (
    <div className="space-y-10">
      <PageHeader title="Jornada" description={streakSummary.headline} />

      <dl className="grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4">
        {numbers.map((item) => (
          <div key={item.label}>
            <dt className="text-sm text-slate-600">{item.label}</dt>
            <dd className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{item.value}</dd>
            <dd className="text-sm text-slate-500">{item.detail}</dd>
          </div>
        ))}
      </dl>

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 sm:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 className="text-lg font-semibold text-slate-900">
            Nível {levelSummary.level}, {levelSummary.title}
          </h2>
          <p className="text-sm text-slate-600">
            {levelSummary.xp} XP, faltam {Math.max(0, levelSummary.nextLevelXp - levelSummary.xp)} para o próximo nível
          </p>
        </div>
        {bar('Progresso no nível atual', levelSummary.progressPct)}
      </section>

      <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
        <Section title="Metas da semana">
          {weeklyGoalCompleted ? (
            <p className="border-t border-slate-200 py-3 text-sm text-emerald-700">Você concluiu todas as metas da semana.</p>
          ) : null}
          <ul>
            {weeklyMissions.map((mission) => (
              <li key={mission.id} className="space-y-3 border-t border-slate-200 py-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{mission.title}</p>
                    <p className="text-sm text-slate-600">{mission.description}</p>
                  </div>
                  {mission.status === 'done' ? (
                    <Badge variant="success">Concluída</Badge>
                  ) : (
                    <Link
                      href={mission.href as Route}
                      className="inline-flex min-h-6 shrink-0 items-center text-sm text-blue-700 hover:underline"
                    >
                      {mission.actionLabel}
                    </Link>
                  )}
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex-1">{bar(mission.title, mission.progressPct)}</div>
                  <span className="text-sm tabular-nums text-slate-600">
                    {mission.current} de {mission.target} {mission.unitLabel}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Últimas semanas">
          <p className="border-t border-slate-200 py-3 text-sm text-slate-600">{personalBest.rankLabel}</p>
          <ul>
            {snapshot.weeklyHistory.map((week, index) => (
              <li key={week.label} className="flex items-center justify-between gap-4 border-t border-slate-200 py-3">
                <div>
                  <p className="text-sm font-medium text-slate-900">{index === 0 ? 'Esta semana' : week.label}</p>
                  <p className="text-sm text-slate-600">
                    Aulas: {week.lessons}, tarefas: {week.homework}, palavras: {week.flashcards}
                  </p>
                </div>
                <span className="shrink-0 text-right text-sm tabular-nums text-slate-900">
                  {week.score} XP
                  {week.score > 0 && week.score === personalBest.bestWeek.score ? (
                    <span className="block text-slate-500">recorde</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <div className="grid gap-10 border-t border-slate-200 pt-8 lg:grid-cols-2 lg:gap-14">
        <Section title="Conquistas">
          <ul>
            {visibleAchievements.map((achievement) => (
              <li key={achievement.id} className="flex items-start justify-between gap-4 border-t border-slate-200 py-3">
                <div>
                  <p className={`text-sm font-medium ${achievement.unlocked ? 'text-slate-900' : 'text-slate-600'}`}>
                    {achievement.title}
                  </p>
                  <p className="text-sm text-slate-600">{achievement.description}</p>
                </div>
                {achievement.unlocked ? (
                  <Badge variant="success">Conquistada</Badge>
                ) : (
                  <span className="shrink-0 text-sm text-slate-500">{achievement.progressLabel}</span>
                )}
              </li>
            ))}
          </ul>
        </Section>

        <div className="space-y-8">
          <Section title="Como ganhar XP">
            <ul>
              {xpRules.map((rule) => (
                <li key={rule.id} className="border-t border-slate-200">
                  <Link
                    href={rule.href as Route}
                    className="-mx-2 flex items-center justify-between gap-4 rounded-lg px-2 py-3 text-sm transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    <span className="font-medium text-slate-900">{rule.title}</span>
                    <span className="tabular-nums text-slate-600">{rule.xp} XP</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>

          <details className="border-t border-slate-200 pt-4 text-sm text-slate-600">
            <summary className="min-h-6 cursor-pointer font-medium text-slate-900">Como funciona a sequência</summary>
            <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed">
              {streakRules.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </details>
        </div>
      </div>
    </div>
  )
}
