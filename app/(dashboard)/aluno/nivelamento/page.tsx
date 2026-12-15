import { Button } from '@/components/ui/button'
import PageHeader from '@/components/dashboard/PageHeader'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import SkillsRadar from '@/components/dashboard/SkillsRadarLazy'
import { evaluatePlacementEligibility } from '@/lib/placement-eligibility'
import { groupPlacementAnswersByModule, summarizePlacementSkills } from '@/lib/placement-test-utils'
import { ArrowRight, CheckCircle2, ChevronDown, RotateCcw, XCircle } from 'lucide-react'
import { formatSaoPauloDate } from '@/lib/dates'

type PlacementAnswerEntry = {
  module?: string
  question?: string
  options?: string[]
  selected?: number
  correct?: boolean
  correctAnswer?: number
}

const SKILL_LABELS: Record<string, string> = {
  grammar: 'Gramática',
  reading: 'Leitura',
  listening: 'Listening',
}

type PlacementHistoryEntry = {
  id: number
  created_at: string
  cefr_level?: string | null
  score?: number | null
  total_questions?: number | null
  answers?: PlacementAnswerEntry[] | null
}

const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

export const dynamic = 'force-dynamic'

export default async function AlunoNivelamentoPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, cefr_level, placement_test_completed, full_name')
    .eq('id', user.id)
    .single()

  if (profile?.role === 'professor') redirect('/professor/nivelamento')

  const [{ data: history }, { data: avaliacoes }, { data: contracts }, { data: invites }] = await Promise.all([
    supabase.from('placement_results').select('*').eq('student_id', user.id).order('created_at', { ascending: false }),
    supabase
      .from('avaliacoes_habilidades')
      .select('*')
      .eq('aluno_id', user.id)
      .order('mes_referencia', { ascending: false })
      .limit(6),
    supabase.from('contratos').select('status, data_inicio, data_fim').eq('aluno_id', user.id).neq('status', 'cancelado'),
    supabase
      .from('placement_invites')
      .select('status, valid_from, valid_until')
      .eq('student_id', user.id)
      .eq('status', 'pending'),
  ])

  const latestResult = history?.[0] || null
  const currentCefrIdx = CEFR_LEVELS.indexOf(profile?.cefr_level || 'A1')
  const eligibility = evaluatePlacementEligibility({
    placementTestCompleted: profile?.placement_test_completed,
    latestResultAt: latestResult?.created_at || null,
    contracts: (contracts || []) as Array<{ status?: string | null; data_inicio?: string | null; data_fim?: string | null }>,
    invites: (invites || []) as Array<{ status?: string | null; valid_from?: string | null; valid_until?: string | null }>,
  })

  const eligibilityRules = [
    {
      title: 'Primeiro teste',
      body: 'Seu primeiro nivelamento pode ser feito diretamente no portal.',
    },
    {
      title: 'Novo contrato',
      body: 'Quando um novo contrato começa, um novo teste pode ser liberado.',
    },
    {
      title: 'Fim de ciclo',
      body: 'Virada de semestre e encerramento de contrato podem abrir uma nova avaliação.',
    },
    {
      title: 'Ad hoc',
      body: 'Refazer fora dessas janelas depende de aprovação do professor.',
    },
  ]

  return (
    <div className="mx-auto max-w-7xl animate-fade-in space-y-10 pb-16">
      <PageHeader title="Nivelamento" description="Seu nível atual, o histórico de testes e as respostas de cada avaliação">
        {eligibility.allowed ? (
          <Button asChild>
            <Link href="/aluno/teste-nivel">{profile?.placement_test_completed ? 'Refazer teste' : 'Iniciar teste'}</Link>
          </Button>
        ) : (
          <Badge variant="secondary">Novo teste ainda não liberado</Badge>
        )}
      </PageHeader>

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-[0.95fr_1.05fr]">
        <Card className="glass-card overflow-hidden">
          <CardHeader className="border-b border-slate-100 pb-4">
            <CardTitle className="text-base font-semibold text-slate-900">
              Resumo atual
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-100 bg-slate-50 px-5 py-5">
                <p className="text-xs font-medium text-slate-400">Nível CEFR</p>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{profile?.cefr_level || 'A1'}</p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50 px-5 py-5">
                <p className="text-xs font-medium text-slate-400">Último teste</p>
                <p className="mt-2 text-lg font-semibold tracking-tight text-slate-900">
                  {latestResult ? formatSaoPauloDate(latestResult.created_at) : 'Ainda não realizado'}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50 px-5 py-5">
              <p className="text-xs font-medium text-slate-400">Linha de progressão CEFR</p>
              <div className="mt-5 flex items-center justify-between gap-2">
                {CEFR_LEVELS.map((level, idx) => {
                  const isCompleted = idx < currentCefrIdx
                  const isCurrent = idx === currentCefrIdx

                  return (
                    <div key={level} className="flex flex-col items-center gap-2">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-lg text-xs font-semibold transition-colors ${
                          isCompleted
                            ? 'bg-blue-600 text-white'
                            : isCurrent
                              ? 'scale-110 border border-blue-600 bg-white text-blue-600'
                              : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        {level}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="rounded-xl border border-slate-100 bg-white px-5 py-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-slate-400">Status do teste</p>
                  <p className="mt-2 text-lg font-semibold tracking-tight text-slate-900">
                    {profile?.placement_test_completed ? 'Teste concluído' : 'Teste pendente'}
                  </p>
                </div>
                <Badge
                  variant={profile?.placement_test_completed ? 'success' : 'warning'}
                  className="text-xs font-medium"
                >
                  {profile?.placement_test_completed ? 'Concluído' : 'Pendente'}
                </Badge>
              </div>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50 px-5 py-5">
              <p className="text-xs font-medium text-slate-400">Janela de novo teste</p>
              <p className="mt-2 text-lg font-semibold tracking-tight text-slate-900">{eligibility.title}</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">{eligibility.description}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="glass-card overflow-hidden">
          <CardHeader className="border-b border-slate-100 pb-4">
            <CardTitle className="text-base font-semibold text-slate-900">
              Habilidades
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-6">
            <SkillsRadar data={avaliacoes || []} />
          </CardContent>
        </Card>
      </div>

      <Card className="glass-card overflow-hidden">
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="text-base font-semibold text-slate-900">
            Quando um novo teste pode acontecer
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-6">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {eligibilityRules.map((rule) => (
              <div key={rule.title} className="border-t border-slate-200 pt-3">
                <p className="text-sm font-medium text-slate-900">{rule.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{rule.body}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="glass-card overflow-hidden">
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="text-base font-semibold text-slate-900">
            Histórico de testes
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-8 pt-6">
          {!history || history.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
              <p className="text-lg font-semibold tracking-tight text-slate-900">Nenhum teste realizado ainda</p>
              <p className="mt-2 text-sm text-slate-500">
                Assim que você concluir seu primeiro nivelamento, o histórico aparecerá aqui.
              </p>
              {eligibility.allowed ? (
                <Link
                  href="/aluno/teste-nivel"
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-blue-700"
                >
                  Iniciar teste
                  <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <div className="mt-5 inline-flex items-center gap-2 rounded-lg border border-slate-200 px-5 py-3 text-sm font-medium text-slate-400">
                  Aguardando liberação
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-8">
              {(history as PlacementHistoryEntry[]).map((test) => {
                const answers = (test.answers as PlacementAnswerEntry[]) || []
                const correctAnswers = answers.filter((answer) => answer.correct).length
                const wrongAnswers = answers.filter((answer) => answer.correct === false).length
                const skillSummary = summarizePlacementSkills(answers)

                return (
                  <div key={test.id} className="rounded-xl border border-slate-100 bg-white p-4 sm:p-6">
                    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-blue-500">
                          {new Date(test.created_at).toLocaleDateString('pt-BR', {
                            timeZone: 'America/Sao_Paulo',
                            day: '2-digit',
                            month: 'long',
                            year: 'numeric',
                          })}
                        </p>
                        <div className="flex flex-wrap items-center gap-3">
                          <p className="text-2xl font-semibold tracking-tight text-slate-900">CEFR {test.cefr_level}</p>
                          <Badge variant="secondary" className="text-xs font-medium">
                            {test.score}/{test.total_questions} pontos
                          </Badge>
                        </div>
                      </div>

                      {eligibility.allowed ? (
                        <Link
                          href="/aluno/teste-nivel"
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
                        >
                          Refazer teste
                          <RotateCcw className="h-4 w-4" />
                        </Link>
                      ) : (
                        <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-400">
                          Aguardando liberação
                        </div>
                      )}
                    </div>

                    {skillSummary.length > 0 ? (
                      <div className="mt-6 grid gap-3 sm:grid-cols-3">
                        {skillSummary.map((skill) => (
                          <div key={skill.module} className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3">
                            <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                              <span>{SKILL_LABELS[skill.module] || skill.module}</span>
                              <span className="text-slate-400">
                                {skill.score}/{skill.total}
                              </span>
                            </div>
                            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                              <div
                                className="h-full rounded-full bg-blue-500"
                                style={{ width: `${Math.round(skill.ratio * 100)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : null}

                    {answers.length > 0 && answers[0].question ? (
                      <details className="mt-6 overflow-hidden rounded-xl border border-slate-100 bg-slate-50">
                        <summary className="flex cursor-pointer list-none flex-col items-start gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5">
                          <div className="space-y-2">
                            <p className="text-xs font-medium text-slate-400">
                              Detalhamento das respostas
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <Badge variant="success" className="text-xs font-medium">
                                {correctAnswers} corretas
                              </Badge>
                              <Badge variant="destructive" className="text-xs font-medium">
                                {wrongAnswers} incorretas
                              </Badge>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-500">
                            Mostrar ou ocultar perguntas
                            <ChevronDown className="h-4 w-4" />
                          </span>
                        </summary>

                        <div className="space-y-6 border-t border-slate-100 px-3 py-4 sm:px-5 sm:py-5">
                          {groupPlacementAnswersByModule(answers).map((group) => {
                            const groupWrong = group.items.filter((item) => item.correct === false).length
                            return (
                              <div key={`${test.id}-${group.module}`} className="space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                  <p className="text-xs font-medium text-blue-500">
                                    {SKILL_LABELS[group.module] || 'Outras questões'}
                                  </p>
                                  <span className="text-xs font-medium text-slate-400">
                                    {group.items.length - groupWrong}/{group.items.length} corretas
                                  </span>
                                </div>
                                <div className="grid gap-3">
                                  {group.items.map((answer, index) => (
                                    <div
                                      key={`${test.id}-${group.module}-${index}`}
                                      className={`min-w-0 rounded-xl border px-3 py-4 sm:px-5 sm:py-5 ${
                                        answer.correct ? 'border-emerald-100 bg-emerald-50/60' : 'border-rose-100 bg-rose-50/60'
                                      }`}
                                    >
                                      <div className="flex items-start gap-3 sm:gap-4">
                                        <div
                                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white ${
                                            answer.correct ? 'bg-emerald-500' : 'bg-rose-500'
                                          }`}
                                        >
                                          {answer.correct ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                                        </div>
                                        <div className="min-w-0 flex-1 space-y-3 break-words">
                                          <p className="text-sm font-medium leading-relaxed text-slate-900">
                                            {index + 1}. {answer.question || 'Questão sem texto disponível'}
                                          </p>
                                          <div className="space-y-1 rounded-lg bg-white/70 p-3 sm:p-4">
                                            <p className={`text-xs font-semibold ${answer.correct ? 'text-emerald-700' : 'text-rose-700'}`}>
                                              <span className="mr-2 text-xs font-medium opacity-70">
                                                Sua resposta:
                                              </span>
                                              {typeof answer.selected === 'number' && answer.options
                                                ? answer.options[answer.selected]
                                                : 'Resposta não identificada'}
                                            </p>
                                            {!answer.correct && typeof answer.correctAnswer === 'number' && answer.options ? (
                                              <p className="text-xs font-semibold text-emerald-700">
                                                <span className="mr-2 text-xs font-medium opacity-70">
                                                  Correta:
                                                </span>
                                                {answer.options[answer.correctAnswer]}
                                              </p>
                                            ) : null}
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </details>
                    ) : null}
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
