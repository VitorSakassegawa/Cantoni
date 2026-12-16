import { createServiceClient } from '@/lib/supabase/server'
import { getSession } from '@/lib/supabase/session'
export const dynamic = 'force-dynamic'
import { redirect, notFound } from 'next/navigation'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { AlertCircle, Calendar, ChevronDown, ChevronLeft, GraduationCap, Trash2 } from 'lucide-react'
import AulasTimeline from '@/components/dashboard/AulasTimeline'
import StatusContratoSelect from '@/components/dashboard/StatusContratoSelect'
import CancelContractButton from '@/components/dashboard/CancelContractButton'
import ContratoForm from '@/components/dashboard/ContratoForm'
import DeleteAlunoBtn from '@/components/dashboard/DeleteAlunoBtn'
import SkillsRadar from '@/components/dashboard/SkillsRadarLazy'
import SkillEvaluationForm from '@/components/dashboard/SkillEvaluationForm'
import AiSkillEstimate from '@/components/dashboard/AiSkillEstimate'
import NextLessonPrep from '@/components/dashboard/NextLessonPrep'
import NotificationFeed from '@/components/dashboard/NotificationFeed'
import ResendAccessButton from '@/components/dashboard/ResendAccessButton'
import WhatsAppLinkButton from '@/components/dashboard/WhatsAppLinkButton'
import IssueDocumentButton from '@/components/documents/IssueDocumentButton'
import ExternalSignatureGuide from '@/components/documents/ExternalSignatureGuide'
import ExternalSignatureStatusBadge from '@/components/documents/ExternalSignatureStatusBadge'
import type {
  ActivityLogSummary,
  ContractAddendumSummary,
  ContractCancellationSummary,
  DocumentIssuanceSummary,
  PaymentWithEffectiveStatus,
  StudentContractSummary,
  TimelineAula,
} from '@/lib/dashboard-types'
import { buildAttentionCandidate, buildRenewalCandidate, type FeedItem } from '@/lib/insights'
import { LEECH_THRESHOLD } from '@/lib/flashcards-srs'
import { toLessonListItem } from '@/lib/lesson-list'
import { isAwaitingCompletion } from '@/lib/lesson-reschedule'
import { averageSkillScores, hasAnySkillScore, type SkillScores } from '@/lib/lesson-skills'
import { extractTeacherOnlySections } from '@/lib/lesson-summary-filter'
import { withEffectivePaymentStatus } from '@/lib/payments'
import { resolveCpf } from '@/lib/cpf-security'
import { formatCurrency, formatDate, formatDateOnly, formatDateTime, formatLevel } from '@/lib/utils'
import {
  buildFirstAccessWhatsAppMessage,
  buildGeneralWhatsAppMessage,
  buildPaymentWhatsAppMessage,
  buildWhatsAppUrl,
} from '@/lib/whatsapp'
import { formatSaoPauloDate } from '@/lib/dates'

type RouteParams = Promise<{ id: string }>

export default async function AlunoDetailPage({ params }: { params: RouteParams }) {
  const { id } = await params
  const { supabase, user, profile } = await getSession()
  if (!user) redirect('/login')
  if (profile?.role !== 'professor') redirect('/aluno')
  const serviceSupabase = await createServiceClient()

  // Everything keyed by the student id is asked for at once. The skill scores and
  // the `lapses` column are optional (pre-migration): on error they show nothing.
  const [
    { data: alunoRow },
    { data: contratos },
    { data: remarcacoes },
    { data: avaliacoes },
    { data: skillRows },
    { data: leechRows },
    { data: activityLogs },
  ] = await Promise.all([
    supabase.from('profiles').select('*, cpf_encrypted').eq('id', id).single(),
    supabase.from('contratos').select('*, planos(*)').eq('aluno_id', id).order('created_at', { ascending: false }),
    supabase.from('remarcacoes_mes').select('*').eq('aluno_id', id).order('mes', { ascending: false }).limit(3),
    supabase
      .from('avaliacoes_habilidades')
      .select('*')
      .eq('aluno_id', id)
      .order('mes_referencia', { ascending: false })
      .limit(1),
    supabase
      .from('aula_skill_scores')
      .select('speaking, listening, reading, writing')
      .eq('aluno_id', id)
      .order('created_at', { ascending: false })
      .limit(8),
    supabase
      .from('flashcards')
      .select('id, word, translation, lapses')
      .eq('aluno_id', id)
      .gte('lapses', LEECH_THRESHOLD)
      .order('lapses', { ascending: false })
      .limit(10),
    supabase
      .from('activity_logs')
      .select('id, title, description, severity, created_at')
      .eq('target_user_id', id)
      .order('created_at', { ascending: false })
      .limit(6),
  ])
  const aluno = alunoRow
    ? {
        ...alunoRow,
        cpf: resolveCpf(alunoRow),
      }
    : null
  if (!aluno) notFound()

  const contractList = (contratos as StudentContractSummary[] | null | undefined) || []
  const contrato = contractList.find((entry) => entry.status === 'ativo') || contractList[0]

  const contractIds = contractList.map((entry) => entry.id)
  const [
    { data: aulas },
    { data: pagamentos },
    { data: addenda },
    { data: cancellationRecords },
    { data: documentIssuances },
  ] = await Promise.all([
    // Notes and summaries are only readable by the server (role checked above).
    serviceSupabase
      .from('aulas')
      .select('*, contratos!inner(tipo_contrato)')
      .eq('contrato_id', contrato?.id || 0)
      .order('data_hora'),
    supabase.from('pagamentos').select('*').eq('contrato_id', contrato?.id || 0).order('parcela_num'),
    supabase
      .from('contract_addenda')
      .select('*')
      .in('contract_id', contractIds)
      .order('created_at', { ascending: false })
      .limit(10),
    supabase
      .from('contract_cancellations')
      .select('*')
      .in('contract_id', contractIds)
      .order('created_at', { ascending: false })
      .limit(10),
    supabase
      .from('document_issuances')
      .select('id, kind, version, status, created_at, external_signature_status')
      .eq('contract_id', contrato?.id || 0)
      .order('version', { ascending: false }),
  ])

  const lessonList = (aulas as TimelineAula[] | null | undefined) || []
  const pagamentosComStatus: PaymentWithEffectiveStatus[] = (
    (pagamentos as PaymentWithEffectiveStatus[] | null | undefined) || []
  ).map((payment) => withEffectivePaymentStatus(payment))
  const paidPaymentsCount = pagamentosComStatus.filter((payment) => payment.status === 'pago').length
  const openPaymentsCount = pagamentosComStatus.filter((payment) => payment.status !== 'pago').length
  const overduePaymentsCount = pagamentosComStatus.filter((payment) => payment.effectiveStatus === 'atrasado').length
  const totalPaymentsCount = pagamentosComStatus.length
  const nextOpenPayment = pagamentosComStatus.find((payment) => payment.status !== 'pago')
  const paidAmount = pagamentosComStatus
    .filter((payment) => payment.status === 'pago')
    .reduce((sum, payment) => sum + Number(payment.valor || 0), 0)
  const openAmount = pagamentosComStatus
    .filter((payment) => payment.status !== 'pago')
    .reduce((sum, payment) => sum + Number(payment.valor || 0), 0)
  const completedLessonsCount = lessonList.filter((lesson) =>
    ['dada', 'finalizado'].includes(lesson.status)
  ).length
  const futureLessonsCount = lessonList.filter(
    (lesson) =>
      ['agendada', 'confirmada', 'pendente_remarcacao'].includes(lesson.status) && !isAwaitingCompletion(lesson)
  ).length
  // Attendance: dadas vs faltas (no-shows). Reschedules are tracked separately —
  // they don't lower presence, but a high count is its own signal.
  const noShowCount = lessonList.filter((lesson) => lesson.status === 'falta').length
  const rescheduledCount = lessonList.filter((lesson) => lesson.status === 'remarcada').length
  const attendanceDenominator = completedLessonsCount + noShowCount
  const attendanceRate = attendanceDenominator > 0
    ? Math.round((completedLessonsCount / attendanceDenominator) * 100)
    : null
  const generalWhatsAppHref = buildWhatsAppUrl(aluno.phone, buildGeneralWhatsAppMessage(aluno.full_name))
  const firstAccessWhatsAppHref = buildWhatsAppUrl(aluno.phone, buildFirstAccessWhatsAppMessage(aluno.full_name))
  const paymentWhatsAppHref = nextOpenPayment
    ? buildWhatsAppUrl(
        aluno.phone,
        buildPaymentWhatsAppMessage({
          studentName: aluno.full_name,
          amount: formatCurrency(nextOpenPayment.valor),
          dueDate: formatDateOnly(nextOpenPayment.data_vencimento),
          installmentLabel: `parcela ${nextOpenPayment.parcela_num}/${totalPaymentsCount || 1}`,
        })
      )
    : null

  const currentAvaliacao = avaliacoes?.[0]

  // AI per-skill estimates from recent lessons (rolling average). Tolerant of
  // the table not existing yet (pre-migration) → just shows nothing.
  const aiSkillScores = averageSkillScores((skillRows ?? []) as SkillScores[])

  // Flashcard leeches (cards the student keeps failing). Tolerant of the
  // `lapses` column not existing yet (pre-migration) → just shows nothing.
  const leechCards = (leechRows ?? []) as Array<{ id: string; word: string; translation: string; lapses: number }>

  // Next-lesson prep (teacher-only): weakest skill + leech vocab + the AI's
  // recent error notes — all from data already loaded above.
  const SKILL_LABELS_PREP: Record<string, string> = {
    speaking: 'Speaking',
    listening: 'Listening',
    reading: 'Reading',
    writing: 'Writing',
  }
  let weakestSkill: { label: string; value: number } | null = null
  for (const [key, value] of Object.entries(aiSkillScores)) {
    if (typeof value === 'number' && (!weakestSkill || value < weakestSkill.value)) {
      weakestSkill = { label: SKILL_LABELS_PREP[key] || key, value }
    }
  }
  const leechWords = leechCards.map((c) => c.word).slice(0, 8)
  const latestSummarized = [...lessonList]
    .reverse()
    .find((l) => (l as { ai_summary_pt?: string | null }).ai_summary_pt)
  const recentErrors = extractTeacherOnlySections(
    (latestSummarized as { ai_summary_pt?: string | null } | undefined)?.ai_summary_pt
  )
  const recentErrorsLabel = latestSummarized?.data_hora
    ? formatSaoPauloDate(latestSummarized.data_hora)
    : undefined

  const renewalCandidate = contrato ? buildRenewalCandidate({ ...contrato, profiles: aluno }) : null
  const attentionCandidate = contrato
    ? buildAttentionCandidate(
        {
          ...contrato,
          profiles: aluno,
          pagamentos: pagamentosComStatus,
        },
        {
          remarcacoesNoMes: remarcacoes?.[0]?.quantidade || 0,
        }
      )
    : null

  const activityItems: FeedItem[] = (((activityLogs as ActivityLogSummary[] | null | undefined) || []).map((entry) => ({
    id: `prof-student-activity-${entry.id}`,
    title: entry.title,
    description: entry.description,
    severity: entry.severity === 'warning' || entry.severity === 'success' ? entry.severity : 'info',
    meta: formatDateTime(entry.created_at),
  })))

  const addendaList = (addenda as ContractAddendumSummary[] | null | undefined) || []
  const cancellationRecordList =
    (cancellationRecords as ContractCancellationSummary[] | null | undefined) || []
  const documentIssuanceList = (documentIssuances as DocumentIssuanceSummary[] | null | undefined) || []

  const latestContractIssuance = documentIssuanceList.find(
    (entry) => entry.kind === 'contract'
  )
  const latestDeclarationIssuance = documentIssuanceList.find((entry) => entry.kind === 'enrollment_declaration')
  const hasIssuedContract = Boolean(latestContractIssuance)
  const hasIssuedDeclaration = Boolean(latestDeclarationIssuance)

  const progresso = contrato
    ? ((contrato.aulas_dadas || 0) / Math.max(1, contrato.aulas_totais || 0)) * 100
    : 0
  const currentPlanLabel = contrato?.planos?.freq_semana
    ? `${contrato.planos.freq_semana}x por semana`
    : 'Plano não definido'
  const documentsCount = (hasIssuedContract ? 1 : 0) + (hasIssuedDeclaration ? 1 : 0)

  return (
    <div className="mx-auto max-w-7xl space-y-8 pb-20 animate-fade-in">
      <div className="space-y-5">
        <Link
          href="/professor/alunos"
          className="inline-flex min-h-6 items-center gap-2 text-xs font-medium text-slate-400 transition-colors hover:text-blue-600"
        >
          <ChevronLeft className="h-4 w-4" />
          Voltar para alunos
        </Link>

        <div>
          <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between">
            <div className="flex flex-col gap-5 md:flex-row md:items-center">
              <div className="space-y-3">
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">{aluno.full_name}</h1>
                  {aluno.data_inscricao ? (
                    <p className="mt-1 text-sm text-slate-600">Aluno desde {formatDateOnly(aluno.data_inscricao)}</p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  {!contrato ? (
                    <Badge variant="destructive" className="px-3 py-1 text-xs font-medium">
                      Sem contrato ativo
                    </Badge>
                  ) : null}
                  {contrato?.status_financeiro === 'pendente' ? (
                    <Badge variant="warning" className="px-3 py-1 text-xs font-medium">
                      Pagamento pendente
                    </Badge>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 xl:max-w-[560px] xl:justify-end">
              <Button asChild variant="outline">
                <Link href={`/professor/alunos/${id}/perfil`}>
                  Editar perfil
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href={`/documentos/relatorio-mensal/${id}`}>
                  Relatório mensal
                </Link>
              </Button>
              <ResendAccessButton
                alunoId={id}
               
              />
              <WhatsAppLinkButton
                href={firstAccessWhatsAppHref}
                label="Avisar no WhatsApp"
                className="h-10 px-4"
              />
              {contrato ? (
                <>
                  <IssueDocumentButton
                    contractId={contrato.id}
                    kind="contract"
                    label={hasIssuedContract ? 'Reemitir contrato' : 'Emitir contrato'}
                    loadingLabel={hasIssuedContract ? 'Reemitindo...' : 'Emitindo...'}
                    successMessage={
                      hasIssuedContract
                        ? 'Nova versão do contrato emitida com os dados atuais.'
                        : 'Contrato emitido com sucesso.'
                    }
                    className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-50"
                  />
                  <IssueDocumentButton
                    contractId={contrato.id}
                    kind="enrollment_declaration"
                    label={hasIssuedDeclaration ? 'Reemitir declaração' : 'Emitir declaração'}
                    loadingLabel={hasIssuedDeclaration ? 'Reemitindo...' : 'Emitindo...'}
                    successMessage={
                      hasIssuedDeclaration
                        ? 'Nova versão da declaração emitida com os dados atuais.'
                        : 'Declaração emitida com sucesso.'
                    }
                    className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-50"
                  />
                </>
              ) : null}
              {contrato && paidPaymentsCount > 0 && openPaymentsCount > 0 ? (
                <Button asChild variant="outline">
                  <Link href={`/professor/alunos/${id}/contrato/renegociar?id=${contrato.id}`}>
                    Renegociar saldo
                  </Link>
                </Button>
              ) : null}
              <Button asChild >
                <Link href={`/professor/alunos/${id}/contrato/novo`}>
                  Novo contrato
                </Link>
              </Button>
            </div>
          </div>

          {contrato?.status_financeiro === 'pendente' ? (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4">
              <p className="text-xs font-medium text-amber-700">Atenção financeira</p>
              <p className="mt-1 text-sm text-amber-950/80">
                Regularize o financeiro antes de renovar para evitar ruído entre contrato, agenda e pagamentos.
              </p>
            </div>
          ) : null}

          {contrato && (hasIssuedContract || hasIssuedDeclaration) ? (
            <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/90 px-5 py-4">
              <p className="text-xs font-medium text-blue-700">Reemissão disponível</p>
              <p className="mt-1 text-sm text-blue-900/80">
                Se dados do aluno ou do professor forem atualizados, reemita o documento para congelar uma nova versão com as informações atuais do portal.
              </p>
            </div>
          ) : null}
        </div>

        {contrato ? (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Card>
              <CardContent className="p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm text-slate-600">Contrato vigente</p>
                    <h3 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
                      {contrato.semestre} {contrato.ano}
                    </h3>
                    <p className="mt-2 text-sm text-slate-500">{currentPlanLabel}</p>
                  </div>
                </div>
                <div className="mt-5 rounded-lg bg-slate-50 px-4 py-3">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-xs font-medium text-slate-400">Progresso</span>
                    <span className="text-sm font-semibold text-blue-600">{Math.round(progresso)}%</span>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full rounded-full lms-gradient" style={{ width: `${progresso}%` }} />
                  </div>
                  <p className="mt-3 text-xs font-medium text-slate-500">
                    {contrato.aulas_dadas} de {contrato.aulas_totais} aulas concluídas • faltam {contrato.aulas_restantes}
                  </p>
                  {attendanceRate !== null ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
                      <span className={`text-xs font-medium ${
                        attendanceRate >= 90 ? 'text-emerald-600' : attendanceRate >= 75 ? 'text-amber-600' : 'text-rose-600'
                      }`}>
                        Presença {attendanceRate}%
                      </span>
                      <span className="text-xs font-medium text-slate-400">
                        {noShowCount} falta(s) • {rescheduledCount} remarcação(ões)
                      </span>
                    </div>
                  ) : null}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm text-slate-600">Financeiro</p>
                    <h3 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
                      {overduePaymentsCount > 0 ? `${overduePaymentsCount} em atraso` : `${openPaymentsCount} em aberto`}
                    </h3>
                    <p className="mt-2 text-sm text-slate-500">
                      {nextOpenPayment
                        ? `Próximo vencimento em ${formatDateOnly(nextOpenPayment.data_vencimento)}`
                        : 'Sem parcelas pendentes no momento'}
                    </p>
                  </div>
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  <Badge variant={overduePaymentsCount > 0 ? 'destructive' : 'success'} className="px-3 py-1 text-xs font-medium">
                    {overduePaymentsCount > 0 ? 'Ação necessária' : 'Em dia'}
                  </Badge>
                  <Badge variant="outline" className="border-slate-200 px-3 py-1 text-xs font-medium text-slate-500">
                    {paidPaymentsCount} paga(s) • {openPaymentsCount} aberta(s)
                  </Badge>
                </div>
                <div className="mt-5">
                  <WhatsAppLinkButton href={paymentWhatsAppHref} label="Cobrar no WhatsApp" className="h-10 rounded-lg px-4" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm text-slate-600">Documentos</p>
                    <h3 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{documentsCount} emitido(s)</h3>
                    <p className="mt-2 text-sm text-slate-500">
                      {hasIssuedContract ? 'Contrato emitido' : 'Sem contrato emitido'}
                      {hasIssuedDeclaration ? ' • Declaração emitida' : ''}
                    </p>
                  </div>
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  {latestContractIssuance ? (
                    <Badge variant="outline" className="border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
                      Contrato v{latestContractIssuance.version}
                    </Badge>
                  ) : null}
                  {latestDeclarationIssuance ? (
                    <Badge variant="outline" className="border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
                      Declaração v{latestDeclarationIssuance.version}
                    </Badge>
                  ) : null}
                </div>
                {latestContractIssuance ? (
                  <div className="mt-4">
                    <ExternalSignatureStatusBadge status={latestContractIssuance.external_signature_status} />
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>
        ) : null}

        {contrato ? <ExternalSignatureGuide audience="professor" compact /> : null}
      </div>

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-8">
          <Card className="overflow-hidden">
            <CardHeader className="border-b px-6 border-slate-200 bg-slate-50 py-4">
              <CardTitle className="text-base font-semibold text-slate-900">Informações pessoais</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6 pt-6">
              <div className="flex items-start gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-400">E-mail</p>
                  <p className="truncate text-xs font-medium text-slate-700">{aluno.email}</p>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <div>
                  <p className="text-xs font-medium text-slate-400">WhatsApp</p>
                  <p className="text-xs font-medium text-slate-700">{aluno.phone || 'Não informado'}</p>
                  <div className="mt-3">
                    <WhatsAppLinkButton href={generalWhatsAppHref} label="Abrir conversa" className="h-9 rounded-lg px-3" />
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <div>
                  <p className="text-xs font-medium text-slate-400">CPF</p>
                  <p className="text-xs font-medium text-slate-700">{aluno.cpf || 'Não informado'}</p>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <div>
                  <p className="text-xs font-medium text-slate-400">Nascimento</p>
                  <p className="text-xs font-medium text-slate-700">{formatDateOnly(aluno.birth_date)}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader className="border-b px-6 border-slate-200 bg-slate-50 py-4">
              <CardTitle className="text-base font-semibold text-slate-900">
                Habilidades
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6 pt-6">
              <SkillsRadar data={avaliacoes || []} />
              {hasAnySkillScore(aiSkillScores) && (
                <AiSkillEstimate scores={aiSkillScores} lessonCount={(skillRows ?? []).length} />
              )}
              {leechCards.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                  <p className="flex items-center gap-2 text-xs font-medium text-amber-700">
                    <AlertCircle className="h-3.5 w-3.5" /> Vocabulário com dificuldade recorrente
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {leechCards.map((card) => (
                      <span key={card.id} className="rounded-lg border border-amber-100 bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
                        {card.word}
                        <span className="ml-1 text-amber-600">·{card.lapses}×</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <NextLessonPrep
                weakestSkill={weakestSkill}
                leechWords={leechWords}
                recentErrors={recentErrors}
                recentErrorsLabel={recentErrorsLabel}
              />
              <div className="border-t border-slate-100 pt-6">
                <p className="mb-4 text-xs font-medium text-slate-400">Atualizar avaliação mensal</p>
                <SkillEvaluationForm alunoId={id} initialData={currentAvaliacao} />
              </div>
            </CardContent>
          </Card>

          {attentionCandidate ? (
            <Card className="overflow-hidden">
              <CardHeader className="border-b px-6 border-slate-200 bg-slate-50 py-4">
                <CardTitle className="text-base font-semibold text-slate-900">Pontos de atenção</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-6">
                <p className="text-sm text-slate-600">Pontuação {attentionCandidate.score}</p>
                <div className="space-y-2">
                  {attentionCandidate.reasons.map((reason) => (
                    <div key={reason} className="border-t border-slate-200 pt-2 text-sm text-slate-900">
                      {reason}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>

        <div className="space-y-8">
          {contrato ? (
            <Card className="overflow-hidden">
              <CardContent className="p-6 md:p-10">
                <div className="flex flex-col gap-8 xl:flex-row xl:justify-between">
                  <div className="min-w-0 flex-1 space-y-8">
                    <div className="grid gap-6 md:grid-cols-2">
                      <div className="space-y-3">
                        <p className="text-xs font-medium text-slate-400">Semestre ativo</p>
                        <div className="flex flex-wrap items-center gap-3">
                          <h4 className="text-2xl font-semibold tracking-tight text-slate-900">
                            {contrato.semestre} {contrato.ano}
                          </h4>
                          <StatusContratoSelect contrato={contrato} />
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          <Button asChild variant="ghost" size="sm" className="h-9 rounded-lg px-0 text-sm font-medium text-blue-600 hover:bg-transparent">
                            <Link href={`/professor/alunos/${id}/contrato/editar`}>
                              Editar contrato
                            </Link>
                          </Button>
                          <CancelContractButton
                            contractId={contrato.id}
                            studentId={id}
                            studentName={aluno.full_name}
                            contractStatus={contrato.status}
                            contractValue={Number(contrato.valor || 0)}
                            totalLessons={Number(contrato.aulas_totais || 0)}
                            completedLessons={completedLessonsCount}
                            futureLessons={futureLessonsCount}
                            paidAmount={paidAmount}
                            openAmount={openAmount}
                            contractEndDate={contrato.data_fim}
                          />
                        </div>
                      </div>

                      <div className="space-y-3">
                        <p className="text-xs font-medium text-slate-400">Programa de estudo</p>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge className="border-none bg-slate-100 text-slate-700">
                            {contrato.planos?.freq_semana}x / semana
                          </Badge>
                          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                            <GraduationCap className="h-4 w-4 text-blue-500" /> {formatLevel(contrato.nivel_atual)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="flex items-end justify-between gap-4">
                        <p className="text-xs font-medium text-slate-400">Progresso de aulas</p>
                        <p className="text-xl font-semibold tracking-tight text-blue-600">
                          {contrato.aulas_dadas} <span className="text-slate-300">/ {contrato.aulas_totais}</span>
                        </p>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-200">
                        <div className="h-full rounded-lg lms-gradient" style={{ width: `${progresso}%` }} />
                      </div>
                      <div className="flex flex-wrap justify-between gap-2 text-xs font-medium text-slate-400">
                        <span>Lecionadas</span>
                        <span>{Math.round(progresso)}% concluído</span>
                        <span>Faltantes: {contrato.aulas_restantes}</span>
                      </div>
                    </div>
                  </div>

                  <div className="w-full rounded-xl bg-slate-50 p-6 xl:w-[280px]">
                    <div className="space-y-5">
                      <div className="flex items-center gap-3">
                        <div>
                          <p className="text-xs font-medium text-slate-400">Aproveitamento</p>
                          <p className="text-xs font-semibold text-slate-900">{progresso >= 70 ? 'Excelente' : progresso >= 40 ? 'Consistente' : 'Em construção'}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div>
                          <p className="text-xs font-medium text-slate-400">Livro atual</p>
                          <p className="text-xs font-semibold text-slate-900">{contrato.livro_atual || 'Não definido'}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div>
                          <p className="text-xs font-medium text-slate-400">Horário base</p>
                          <p className="text-xs font-semibold text-slate-900">{contrato.horario || '--:--'}h</p>
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
                        <p className="text-xs font-medium text-slate-400">Período</p>
                        <p className="mt-1 text-xs font-semibold text-slate-900">
                          {formatDateOnly(contrato.data_inicio)} até {formatDateOnly(contrato.data_fim)}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-8 animate-in slide-in-from-bottom-4">
              <div className="flex flex-col items-center gap-4 rounded-xl border border-amber-100 bg-amber-50 p-10 text-center">
                <AlertCircle className="h-12 w-12 text-amber-500" />
                <h3 className="text-xl font-semibold tracking-tight text-amber-900">Finalizar cadastro: novo contrato</h3>
                <p className="max-w-md text-amber-800">
                  Para que o aluno possa acessar aulas, pagamentos e documentos, configure abaixo o contrato inicial.
                </p>
              </div>

              <ContratoForm alunoId={id} defaultNivel={aluno.nivel} />
            </div>
          )}

          {renewalCandidate ? (
            <Card className="overflow-hidden">
              <CardHeader className="border-b px-8 border-slate-200 bg-slate-50 py-4">
                <CardTitle className="text-base font-semibold text-slate-900">Janela de renovação</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col justify-between gap-6 p-8 md:flex-row md:items-center">
                <div className="space-y-2">
                  <p className="text-2xl font-semibold tracking-tight text-slate-900">{renewalCandidate.daysRemaining} dia(s)</p>
                  <p className="text-sm text-slate-500">
                    Contrato perto do término com {renewalCandidate.progressPct}% já concluído.
                  </p>
                </div>
                <Link
                  href={`/professor/alunos/${id}/contrato/novo`}
                  className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-blue-700"
                >
                  Preparar renovação
                </Link>
              </CardContent>
            </Card>
          ) : null}

          <div className="grid grid-cols-1 items-start gap-8 2xl:grid-cols-2">
            <NotificationFeed
              title="Histórico operacional"
              items={activityItems}
              emptyMessage="Sem movimentações registradas para este aluno ainda."
            />

            <details className="group overflow-hidden surface">
              <summary className="flex cursor-pointer list-none items-center justify-between border-b border-transparent px-6 py-4 transition-colors group-open:border-slate-100 hover:bg-slate-100/60">
                <span className="text-sm font-medium text-slate-900">Histórico de aditivos</span>
                <span className="flex items-center gap-2 text-xs font-medium text-slate-400">
                  {addendaList.length} registro{addendaList.length === 1 ? '' : 's'}
                  <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
                </span>
              </summary>
              <div className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-slate-100/50">
                        <th scope="col" className="px-6 py-5 text-sm font-medium text-slate-400">Contrato</th>
                        <th scope="col" className="px-6 py-5 text-sm font-medium text-slate-400">Saldo anterior</th>
                        <th scope="col" className="px-6 py-5 text-sm font-medium text-slate-400">Novo saldo</th>
                        <th scope="col" className="px-6 py-5 text-sm font-medium text-slate-400">Parcelamento</th>
                        <th scope="col" className="px-6 py-5 text-sm font-medium text-slate-400">1.º vencimento</th>
                        <th scope="col" className="px-6 py-5 text-sm font-medium text-slate-400">Criado em</th>
                      </tr>
                    </thead>
                    <tbody>
                      {addendaList.map((entry) => (
                        <tr key={entry.id} className="border-b border-slate-50 transition-colors hover:bg-slate-50/50">
                          <td className="px-6 py-5">
                            <p className="text-sm font-semibold text-slate-900">#{entry.contract_id}</p>
                            <p className="text-xs font-medium text-slate-400">Aditivo #{entry.id}</p>
                          </td>
                          <td className="px-6 py-5 text-sm font-semibold text-slate-700">{formatCurrency(Number(entry.previous_open_value || 0))}</td>
                          <td className="px-6 py-5 text-sm font-semibold text-blue-700">{formatCurrency(Number(entry.new_open_value || 0))}</td>
                          <td className="px-6 py-5 text-xs font-medium text-slate-500">
                            {entry.previous_open_installments}x {'->'} {entry.new_open_installments}x
                          </td>
                          <td className="px-6 py-5 text-xs font-medium text-slate-500">{formatDateOnly(entry.first_due_date)}</td>
                          <td className="px-6 py-5 text-xs font-medium text-slate-500">{formatDateTime(entry.created_at)}</td>
                        </tr>
                      ))}
                      {addendaList.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-6 py-10 text-center text-xs text-slate-400">
                            Nenhum aditivo registrado para este aluno.
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
          </div>

          <details className="group overflow-hidden surface">
            <summary className="flex cursor-pointer list-none items-center justify-between border-b border-transparent px-6 py-4 transition-colors group-open:border-slate-100 hover:bg-slate-100/60">
              <span className="text-sm font-medium text-slate-900">Histórico de cancelamentos</span>
              <span className="flex items-center gap-2 text-xs font-medium text-slate-400">
                {cancellationRecordList.length} registro{cancellationRecordList.length === 1 ? '' : 's'}
                <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
              </span>
            </summary>
            <div className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-slate-100/50">
                      <th scope="col" className="px-6 py-5 text-sm font-medium text-slate-400">Contrato</th>
                      <th scope="col" className="px-6 py-5 text-sm font-medium text-slate-400">Motivo</th>
                      <th scope="col" className="px-6 py-5 text-sm font-medium text-slate-400">Financeiro</th>
                      <th scope="col" className="px-6 py-5 text-sm font-medium text-slate-400">Aulas</th>
                      <th scope="col" className="px-6 py-5 text-sm font-medium text-slate-400">Registro</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cancellationRecordList.map((entry) => (
                      <tr key={entry.id} className="border-b border-slate-50 transition-colors hover:bg-slate-50/50">
                        <td className="px-6 py-5">
                          <p className="text-sm font-semibold text-slate-900">#{entry.contract_id}</p>
                          <p className="text-xs font-medium text-slate-400">
                            efetivo em {formatDateOnly(entry.effective_date)}
                          </p>
                        </td>
                        <td className="px-6 py-5">
                          <p className="text-xs font-semibold text-slate-700">{entry.reason_label}</p>
                          {entry.reason_details ? (
                            <p className="mt-1 text-xs text-slate-400">{entry.reason_details}</p>
                          ) : null}
                        </td>
                        <td className="px-6 py-5 text-xs font-medium text-slate-500">
                          <p>Pago: {formatCurrency(Number(entry.paid_amount || 0))}</p>
                          <p>Consumido: {formatCurrency(Number(entry.consumed_value || 0))}</p>
                          <p>Aberto: {formatCurrency(Number(entry.outstanding_value || 0))}</p>
                          <p>Crédito: {formatCurrency(Number(entry.credit_value || 0))}</p>
                        </td>
                        <td className="px-6 py-5 text-xs font-medium text-slate-500">
                          <p>Concluídas: {entry.completed_lessons}</p>
                          <p>Canceladas: {entry.future_lessons_cancelled}</p>
                        </td>
                        <td className="px-6 py-5 text-xs font-medium text-slate-500">{formatDateTime(entry.created_at)}</td>
                      </tr>
                    ))}
                    {cancellationRecordList.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-6 py-10 text-center text-xs text-slate-400">
                          Nenhum cancelamento registrado para este aluno.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          </details>

          <Card className="overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between border-b px-8 border-slate-200 bg-slate-50 py-4">
              <CardTitle className="flex items-center gap-3 text-base font-semibold text-slate-900">
                Fluxo de pagamentos
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-slate-100/50">
                      <th scope="col" className="px-6 py-5 text-sm font-medium text-slate-400">Parcela</th>
                      <th scope="col" className="px-6 py-5 text-sm font-medium text-slate-400">Valor</th>
                      <th scope="col" className="px-6 py-5 text-sm font-medium text-slate-400">Vencimento</th>
                      <th scope="col" className="px-6 py-5 text-sm font-medium text-slate-400">Status</th>
                      <th scope="col" className="px-6 py-5 text-right text-sm font-medium text-slate-400">Observação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagamentosComStatus.map((p) => (
                      <tr key={p.id} className="border-b border-slate-50 transition-colors hover:bg-slate-50/50">
                        <td className="px-6 py-5">
                          <span className="text-sm font-semibold text-slate-900">{p.parcela_num}</span>
                          <span className="text-xs font-medium text-slate-300"> / {totalPaymentsCount}</span>
                        </td>
                        <td className="px-6 py-5 text-sm font-semibold text-slate-700">{formatCurrency(p.valor)}</td>
                        <td className="px-6 py-5">
                          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                            <Calendar className="h-3.5 w-3.5 text-slate-300" />
                            {formatDate(p.data_vencimento)}
                          </div>
                        </td>
                        <td className="px-6 py-5">
                          <Badge
                            variant={
                              p.effectiveStatus === 'pago'
                                ? 'success'
                                : p.effectiveStatus === 'atrasado'
                                  ? 'destructive'
                                  : p.effectiveStatus === 'pendente'
                                    ? 'warning'
                                    : 'outline'
                            }
                            className="px-3 py-1 text-xs font-medium"
                          >
                            {p.effectiveStatus}
                          </Badge>
                        </td>
                        <td className="px-6 py-5 text-right">
                          {p.mercadopago_id ? (
                            <Badge className="border-none bg-blue-100 text-xs font-medium text-blue-600">
                              MP: {p.mercadopago_id}
                            </Badge>
                          ) : p.status !== 'pago' ? (
                            <span className="text-xs font-medium text-slate-300">Aguardando pagamento</span>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                    {pagamentosComStatus.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-6 py-10 text-center text-xs text-slate-400">
                          Nenhuma parcela registrada para o contrato atual.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader className="border-b px-8 border-slate-200 bg-slate-50 py-4">
              <CardTitle className="flex items-center gap-3 text-base font-semibold text-slate-900">
                Histórico de contratos
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-slate-100/50">
                      <th scope="col" className="px-6 py-5 text-sm font-medium text-slate-400">ID / tipo</th>
                      <th scope="col" className="px-6 py-5 text-sm font-medium text-slate-400">Período</th>
                      <th scope="col" className="px-6 py-5 text-sm font-medium text-slate-400">Plano</th>
                      <th scope="col" className="px-6 py-5 text-sm font-medium text-slate-400">Status</th>
                      <th scope="col" className="px-6 py-5 text-right text-sm font-medium text-slate-400">Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {contractList.map((entry) => (
                      <tr
                        key={entry.id}
                        className={`border-b border-slate-50 transition-colors hover:bg-slate-50/50 ${
                          entry.status === 'ativo' ? 'bg-blue-50/30' : ''
                        }`}
                      >
                        <td className="px-6 py-5">
                          <p className="text-sm font-semibold text-slate-900">#{entry.id}</p>
                          <p className="text-xs font-medium text-slate-400">{entry.tipo_contrato}</p>
                        </td>
                        <td className="px-6 py-5">
                          <p className="text-xs font-medium text-slate-700">
                            {formatDateOnly(entry.data_inicio)} — {formatDateOnly(entry.data_fim)}
                          </p>
                          <p className="text-xs text-slate-400">
                            {entry.semestre} {entry.ano}
                          </p>
                        </td>
                        <td className="px-6 py-5">
                          <Badge variant="outline" className="border-slate-200 text-xs font-medium text-slate-500">
                            {entry.planos?.freq_semana}x/semana
                          </Badge>
                        </td>
                        <td className="px-6 py-5">
                          <Badge
                            variant={
                              entry.status === 'ativo'
                                ? 'success'
                                : entry.status === 'vencido'
                                  ? 'outline'
                                  : entry.status === 'cancelado'
                                    ? 'destructive'
                                    : 'warning'
                            }
                            className="px-3 py-1 text-xs font-medium"
                          >
                            {entry.status}
                          </Badge>
                        </td>
                        <td className="px-6 py-5 text-right">
                          <Button asChild variant="ghost" size="sm" className="h-8 rounded-lg text-sm font-medium text-blue-600 hover:bg-blue-50">
                            <Link href={`/professor/alunos/${id}/contrato/editar?id=${entry.id}`}>
                              Detalhes
                            </Link>
                          </Button>
                        </td>
                      </tr>
                    ))}
                    {contractList.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-6 py-10 text-center text-xs text-slate-400">
                          Nenhum contrato encontrado para este aluno.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader className="border-b px-8 border-slate-200 bg-slate-50 py-4">
              <CardTitle className="flex items-center gap-3 text-base font-semibold text-slate-900">
                Timeline de aulas
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <AulasTimeline aulas={lessonList.map(toLessonListItem)} showStudentName={false} showContractType isProfessor />
            </CardContent>
          </Card>

          <div className="flex flex-col gap-6 border-t border-slate-100 pt-10 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-rose-50 text-rose-500">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h4 className="mb-1 text-xs font-medium text-rose-600">Zona de perigo</h4>
                <p className="text-xs text-slate-500">
                  Excluir este aluno apagará permanentemente todos os seus dados e registros.
                </p>
              </div>
            </div>
            <DeleteAlunoBtn alunoId={id} alunoNome={aluno.full_name} />
          </div>
        </div>
      </div>
    </div>
  )
}
