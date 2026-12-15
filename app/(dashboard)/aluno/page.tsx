import type { Route } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import CopiarPixBtn from '@/components/dashboard/CopiarPixBtn'
import LoyaltyCard from '@/components/dashboard/LoyaltyCard'
import NotificationFeed from '@/components/dashboard/NotificationFeed'
import PageHeader from '@/components/dashboard/PageHeader'
import Section, { SectionEmpty } from '@/components/dashboard/Section'
import { Button } from '@/components/ui/button'
import { SAO_PAULO_TIME_ZONE, toSaoPauloDateString, todayInSaoPaulo } from '@/lib/dates'
import { getDaysRemaining, type FeedItem } from '@/lib/insights'
import { getMercadoPagoStatusCopy, hasUsablePix, withEffectivePaymentStatus } from '@/lib/payments'
import { getStreakSummary } from '@/lib/streak-utils'
import { createClient } from '@/lib/supabase/server'
import { formatCurrency, formatDateOnly, formatDateTime } from '@/lib/utils'
import type {
  ActivityLogSummary,
  PaymentWithEffectiveStatus,
  StudentContractSummary,
  TimelineAula,
} from '@/lib/dashboard-types'

export const dynamic = 'force-dynamic'

const inSaoPaulo = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: SAO_PAULO_TIME_ZONE, ...options })
const timeFormat = inSaoPaulo({ hour: '2-digit', minute: '2-digit' })
const longDate = inSaoPaulo({ weekday: 'long', day: 'numeric', month: 'long' })
const hourFormat = new Intl.DateTimeFormat('en-US', { timeZone: SAO_PAULO_TIME_ZONE, hour: 'numeric', hourCycle: 'h23' })
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** First sentences of the AI summary as plain text; headings and markup stay in the lesson page. */
function summaryPreview(markdown: string) {
  const text = markdown
    .split('\n')
    .filter((line) => line.trim() && !/^\s*#/.test(line))
    .map((line) => line.replace(/[*_`>]/g, '').replace(/^\s*-\s+/, '').trim())
    .map((line) => (/[.!?:;,]$/.test(line) ? line : `${line}.`))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > 220 ? `${text.slice(0, 220).replace(/\s+\S*$/, '')}…` : text
}

export default async function AlunoDashboard() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()

  if (profile?.role === 'professor') redirect('/professor')

  const { data: contratos } = await supabase
    .from('contratos')
    .select('*, planos(*)')
    .eq('aluno_id', user.id)
    .neq('status', 'cancelado')
    .order('data_inicio', { ascending: false })

  const contratosVigentes = (contratos as StudentContractSummary[] | null | undefined) || []
  const contrato = contratosVigentes.find((item) => item.status === 'ativo') || contratosVigentes[0] || null
  const contratoIds = contratosVigentes.map((item) => item.id)
  const now = new Date().toISOString()

  const [
    { data: proximaAula },
    { data: pagamentos },
    { data: aulasPendentes },
    { data: flashcardsDue },
    { data: activityLogs },
    { data: ultimaAulaData },
    { count: atividadesPendentes },
  ] = await Promise.all([
    supabase
      .from('aulas')
      .select('*')
      .in('contrato_id', contratoIds.length > 0 ? contratoIds : [-1])
      .in('status', ['agendada', 'confirmada'])
      .gte('data_hora', now)
      .order('data_hora')
      .limit(1)
      .maybeSingle(),
    supabase
      .from('pagamentos')
      .select('*')
      .in('contrato_id', contratoIds.length > 0 ? contratoIds : [-1])
      .order('data_vencimento', { ascending: true })
      .order('parcela_num', { ascending: true }),
    supabase
      .from('aulas')
      .select('id, status, data_hora_solicitada')
      .in('contrato_id', contratoIds.length > 0 ? contratoIds : [-1])
      .or(`status.eq.pendente_remarcacao,and(data_hora.gte.${now})`)
      .order('data_hora', { ascending: true })
      .limit(10),
    supabase.from('flashcards').select('id').eq('aluno_id', user.id).lte('next_review', now),
    supabase
      .from('activity_logs')
      .select('id, title, description, severity, created_at')
      .or(`target_user_id.eq.${user.id},actor_user_id.eq.${user.id}`)
      .order('created_at', { ascending: false })
      .limit(5),
    supabase
      .from('aulas')
      .select('id, data_hora, ai_summary_pt, vocabulary_json')
      .in('contrato_id', contratoIds.length > 0 ? contratoIds : [-1])
      .eq('status', 'dada')
      .not('ai_summary_pt', 'is', null)
      .order('data_hora', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('atividade_atribuicoes')
      .select('id', { count: 'exact', head: true })
      .eq('aluno_id', user.id)
      .eq('status', 'pendente'),
  ])

  const pagamentosComStatus: PaymentWithEffectiveStatus[] = (
    (pagamentos as PaymentWithEffectiveStatus[] | null | undefined) || []
  ).map((payment) => withEffectivePaymentStatus(payment))
  const pagamentosPendentes = pagamentosComStatus.filter((payment) => payment.effectiveStatus !== 'pago')
  const pagamentoPendenteComStatus = pagamentosPendentes[0] || null
  const totalParcelasPorContrato = pagamentosComStatus.reduce((acc: Record<number, number>, payment) => {
    acc[payment.contrato_id] = (acc[payment.contrato_id] || 0) + 1
    return acc
  }, {})

  const temRemarcacaoPendente = (((aulasPendentes as TimelineAula[] | null | undefined) || []).some(
    (aula) => aula.status === 'pendente_remarcacao' && !aula.data_hora_solicitada
  ))
  const pendingPaymentProcessorCopy = pagamentoPendenteComStatus
    ? getMercadoPagoStatusCopy(pagamentoPendenteComStatus.mercadopago_status)
    : null

  const daysRemaining = getDaysRemaining(contrato?.data_fim)
  const activityItems: FeedItem[] = (((activityLogs as ActivityLogSummary[] | null | undefined) || []).map((entry) => ({
    id: `student-activity-${entry.id}`,
    title: entry.title,
    description: entry.description,
    severity: entry.severity === 'warning' || entry.severity === 'success' ? entry.severity : 'info',
    meta: formatDateTime(entry.created_at),
  })))

  const streakSummary = getStreakSummary({
    streakCount: profile?.streak_count || 0,
    bestStreak: profile?.best_streak || 0,
    lastActivityDate: profile?.last_activity_date,
  })

  const todayKey = todayInSaoPaulo()
  const nextLesson = proximaAula as TimelineAula | null
  const lastLesson = ultimaAulaData as Pick<TimelineAula, 'id' | 'data_hora' | 'ai_summary_pt' | 'vocabulary_json'> | null
  const lastVocabulary = (lastLesson?.vocabulary_json ?? []).slice(0, 4).map((entry) => entry.word)
  const hasLessonToday = nextLesson ? toSaoPauloDateString(nextLesson.data_hora) === todayKey : false
  const hour = Number(hourFormat.format(new Date()))
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'
  const flashcardsCount = flashcardsDue?.length || 0
  const overdue = pagamentoPendenteComStatus?.effectiveStatus === 'atrasado'

  const alerts = [
    overdue && pagamentoPendenteComStatus
      ? {
          id: 'payment-overdue',
          title: `Parcela ${pagamentoPendenteComStatus.parcela_num} em atraso`,
          description: `Venceu em ${formatDateOnly(pagamentoPendenteComStatus.data_vencimento)}.`,
          href: '/aluno/pagamentos',
          action: 'Pagar agora',
        }
      : null,
    temRemarcacaoPendente
      ? {
          id: 'pending-reschedule',
          title: 'Uma remarcação espera sua sugestão de data',
          description: 'Escolha um novo horário para a aula.',
          href: '/aluno/aulas',
          action: 'Sugerir data',
        }
      : null,
    daysRemaining !== null && daysRemaining >= 0 && daysRemaining <= 30
      ? {
          id: 'renewal',
          title:
            daysRemaining === 0
              ? 'Seu contrato termina hoje'
              : `Seu contrato termina em ${daysRemaining} dia${daysRemaining === 1 ? '' : 's'}`,
          description: 'Renove para manter seu horário na agenda.',
          href: '/aluno/pagamentos',
          action: 'Ver contrato',
        }
      : null,
  ].filter((alert) => alert !== null)

  const todo = [
    nextLesson?.homework && !nextLesson.homework_completed
      ? { id: 'homework', title: 'Tarefa da próxima aula', detail: String(nextLesson.homework).trim(), href: '/aluno/aulas' }
      : null,
    atividadesPendentes
      ? {
          id: 'activities',
          title: `${atividadesPendentes} atividade${atividadesPendentes === 1 ? '' : 's'} para fazer`,
          detail: 'Enviadas pelo professor',
          href: '/aluno/atividades',
        }
      : null,
    flashcardsCount > 0
      ? {
          id: 'flashcards',
          title: `Revisar ${flashcardsCount} flashcard${flashcardsCount === 1 ? '' : 's'}`,
          detail: 'Palavras prontas para hoje',
          href: '/aluno/flashcards',
        }
      : null,
  ].filter((item) => item !== null)

  return (
    <div className="space-y-8 lg:space-y-10">
      <PageHeader
        title={`${greeting}, ${profile?.full_name?.trim().split(/\s+/)[0] || 'aluno'}`}
        description={`${capitalize(longDate.format(new Date()))}.${hasLessonToday ? ' Você tem aula hoje.' : ''}`}
      />

      {alerts.length > 0 ? (
        <ul aria-label="Avisos" className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white px-4 sm:px-6">
          {alerts.map((alert) => (
            <li key={alert.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4">
              <div className="flex min-w-0 items-start gap-3">
                <span
                  aria-hidden="true"
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${alert.id === 'payment-overdue' ? 'bg-red-500' : 'bg-amber-500'}`}
                />
                <div>
                  <p className="text-sm font-medium text-slate-900">{alert.title}</p>
                  <p className="text-sm text-slate-600">{alert.description}</p>
                </div>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href={alert.href as Route}>{alert.action}</Link>
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      <section
        aria-label="Próxima aula"
        className="flex flex-col gap-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-8 md:flex-row md:items-center md:justify-between"
      >
        {nextLesson ? (
          <>
            <div className="flex items-center gap-5 sm:gap-8">
              <p className="text-5xl font-semibold tabular-nums tracking-tight text-slate-900 sm:text-6xl">
                {timeFormat.format(new Date(nextLesson.data_hora))}
              </p>
              <div>
                <h2 className="text-base font-semibold text-slate-900 sm:text-lg">Próxima aula</h2>
                <p className="text-sm text-slate-600">
                  {hasLessonToday ? 'Hoje' : capitalize(longDate.format(new Date(nextLesson.data_hora)))},{' '}
                  {nextLesson.duracao_minutos || 45} minutos
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <Button asChild variant="outline" size="lg" className="flex-1 md:flex-none">
                <Link href="/aluno/aulas">Ver aulas</Link>
              </Button>
              {nextLesson.meet_link ? (
                <Button asChild size="lg" className="flex-1 md:flex-none">
                  <a href={nextLesson.meet_link} target="_blank" rel="noopener noreferrer">
                    Entrar na aula
                  </a>
                </Button>
              ) : null}
            </div>
          </>
        ) : (
          <>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Nenhuma aula agendada</h2>
              <p className="text-sm text-slate-600">Suas próximas aulas aparecem aqui quando o professor agendar.</p>
            </div>
            <Button asChild variant="outline" size="lg">
              <Link href="/aluno/calendario">Ver calendário</Link>
            </Button>
          </>
        )}
      </section>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-14">
        <Section title="Antes da aula" action={{ href: '/aluno/atividades', label: 'Ver atividades' }}>
          {todo.length === 0 ? (
            <SectionEmpty>Nada para fazer agora.</SectionEmpty>
          ) : (
            <ul>
              {todo.map((item) => (
                <li key={item.id} className="border-t border-slate-200">
                  <Link
                    href={item.href as Route}
                    className="-mx-2 block rounded-lg px-2 py-3 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    <span className="block text-sm font-medium text-slate-900">{item.title}</span>
                    <span className="line-clamp-3 text-sm text-slate-600">{item.detail}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Na última aula" action={{ href: '/aluno/aulas', label: 'Abrir resumo' }}>
          {lastLesson?.ai_summary_pt ? (
            <div className="space-y-3 border-t border-slate-200 pt-3 text-sm">
              <p className="text-slate-500">{capitalize(longDate.format(new Date(lastLesson.data_hora)))}</p>
              <p className="max-w-prose leading-relaxed text-slate-600">{summaryPreview(lastLesson.ai_summary_pt)}</p>
              {lastVocabulary.length > 0 ? (
                <p className="text-slate-600">
                  Palavras novas: <span className="text-slate-900">{lastVocabulary.join(', ')}</span>
                </p>
              ) : null}
            </div>
          ) : (
            <SectionEmpty>O resumo aparece aqui depois da sua próxima aula.</SectionEmpty>
          )}
        </Section>
      </div>

      <div className="grid gap-8 border-t border-slate-200 pt-8 lg:grid-cols-2 lg:gap-14">
        <Section title="Sequência de estudo" action={{ href: '/aluno/jornada', label: 'Ver jornada' }}>
          <p className="text-2xl font-semibold tracking-tight text-slate-900">
            {profile?.streak_count || 0} dia{profile?.streak_count === 1 ? '' : 's'} seguido
            {profile?.streak_count === 1 ? '' : 's'}
          </p>
          <p className="mt-1 text-sm text-slate-600">{streakSummary.headline}</p>
        </Section>

        <Section title="Mensalidade" action={{ href: '/aluno/pagamentos', label: 'Ver financeiro' }}>
          {pagamentoPendenteComStatus ? (
            <div className="space-y-4">
              <div>
                <p className="text-2xl font-semibold tracking-tight text-slate-900">
                  {formatCurrency(pagamentoPendenteComStatus.valor)}
                </p>
                <p className={`mt-1 text-sm ${overdue ? 'text-red-600' : 'text-slate-600'}`}>
                  {overdue ? 'Venceu' : 'Vence'} em {formatDateOnly(pagamentoPendenteComStatus.data_vencimento)}, parcela{' '}
                  {pagamentoPendenteComStatus.parcela_num} de{' '}
                  {totalParcelasPorContrato[pagamentoPendenteComStatus.contrato_id] || 1}
                </p>
              </div>

              {pagamentoPendenteComStatus.pix_qrcode_base64 && hasUsablePix(pagamentoPendenteComStatus) ? (
                <div className="flex flex-col gap-5 sm:flex-row">
                  <Image
                    src={
                      pagamentoPendenteComStatus.pix_qrcode_base64.startsWith('data:')
                        ? pagamentoPendenteComStatus.pix_qrcode_base64
                        : `data:image/png;base64,${pagamentoPendenteComStatus.pix_qrcode_base64}`
                    }
                    alt="QR Code Pix"
                    width={144}
                    height={144}
                    unoptimized
                    className="light h-36 w-36 rounded-lg border border-slate-200 p-1"
                  />
                  <div className="min-w-0 flex-1 space-y-3">
                    <p className="text-sm text-slate-600">
                      Pague pelo app do seu banco. A confirmação costuma levar até 30 minutos e aparece aqui sozinha.
                    </p>
                    {pagamentoPendenteComStatus.pix_copia_cola ? (
                      <CopiarPixBtn codigo={pagamentoPendenteComStatus.pix_copia_cola} />
                    ) : null}
                    {pagamentoPendenteComStatus.mercadopago_status ? (
                      <p className="text-xs text-slate-500">
                        Mercado Pago:{' '}
                        {pendingPaymentProcessorCopy?.shortLabel || pagamentoPendenteComStatus.mercadopago_status}
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-600">
                  {pendingPaymentProcessorCopy?.detail || 'O código Pix será enviado para seu e-mail em breve.'}
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-600">Tudo em dia.</p>
          )}
          <LoyaltyCard alunoId={user.id} />
        </Section>
      </div>

      <div className="border-t border-slate-200 pt-8">
        <NotificationFeed
          id="historico-recente"
          title="Atividade recente"
          items={activityItems}
          emptyMessage="Sem movimentações recentes."
          initialVisibleCount={3}
        />
      </div>
    </div>
  )
}
