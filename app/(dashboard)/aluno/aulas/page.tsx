import PageHeader from '@/components/dashboard/PageHeader'
import { saoPauloMonthStart } from '@/lib/dates'
import { getSession } from '@/lib/supabase/session'
export const dynamic = 'force-dynamic'
import { redirect } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

import AulasTimeline from '@/components/dashboard/AulasTimeline'
import { getStudentRemarkBlockReason } from '@/lib/insights'
import { createServiceClient } from '@/lib/supabase/server'
import { toLessonListItem } from '@/lib/lesson-list'
import { hydrateHomeworkAttachmentUrls } from '@/lib/homework-storage'
import type { TimelineAula } from '@/lib/dashboard-types'
import { formatDateOnly } from '@/lib/utils'

type StudentContractSummary = {
  id: number
  status: string
  aulas_dadas: number | null
  aulas_totais: number | null
  aulas_restantes: number | null
  data_inicio: string
  data_fim: string
  planos?: {
    remarca_max_mes?: number | null
    descricao?: string | null
  } | null
}

type MonthlyRescheduleSummary = {
  mes: string
  quantidade: number
}

export default async function AlunoAulasPage() {
  const { supabase, user } = await getSession()
  if (!user) redirect('/login')
  const serviceSupabase = await createServiceClient()

  const [{ data: contratos }, { data: remarcacoesMes }] = await Promise.all([
    supabase
      .from('contratos')
      .select(
        'id, status, aulas_dadas, aulas_totais, aulas_restantes, data_inicio, data_fim, planos(remarca_max_mes, descricao)'
      )
      .eq('aluno_id', user.id)
      .neq('status', 'cancelado'),
    supabase
      .from('remarcacoes_mes')
      .select('mes, quantidade')
      .eq('aluno_id', user.id)
      .order('mes', { ascending: false }),
  ])

  const contratosList: StudentContractSummary[] = (contratos || []).map((contrato) => ({
    ...contrato,
    planos: Array.isArray(contrato.planos) ? contrato.planos[0] || null : contrato.planos || null,
  }))
  const contratosAtivos = contratosList.filter((contrato) => contrato.status === 'ativo')
  const contratoAtual = contratosAtivos[0] || contratosList[0] || null
  const contratoIds = contratosList.map((contrato) => contrato.id)
  const remarcacaoLimitByContratoId = contratosList.reduce((acc: Record<number, number | null>, contrato) => {
    acc[contrato.id] = contrato?.planos?.remarca_max_mes ?? null
    return acc
  }, {})

  const progressPct = contratoAtual
    ? Math.round(((contratoAtual.aulas_dadas || 0) / Math.max(1, contratoAtual.aulas_totais || 1)) * 100)
    : 0

  const monthlyReschedules: MonthlyRescheduleSummary[] = remarcacoesMes || []

  const currentMonth = saoPauloMonthStart()
  const currentMonthlyReschedules =
    monthlyReschedules.find((entry) => entry.mes === currentMonth)?.quantidade || 0
  const currentMonthlyLimit = contratoAtual?.planos?.remarca_max_mes ?? 0
  const currentMonthlyAvailable =
    typeof currentMonthlyLimit === 'number' ? Math.max(0, currentMonthlyLimit - currentMonthlyReschedules) : 0

  // Service role: the notes and summaries are not readable with the student's session.
  // The contract ids above are the student's own; toLessonListItem drops the hidden text.
  const { data: aulas } = await serviceSupabase
    .from('aulas')
    .select('*')
    .in('contrato_id', contratoIds)
    .order('data_hora', { ascending: true })

  const aulasComRegras: TimelineAula[] = (aulas as TimelineAula[] | null | undefined || []).map((lesson) => ({
    ...toLessonListItem(lesson),
    remarkBlockReason: getStudentRemarkBlockReason({
      status: lesson.status,
      hasRequestedDate: Boolean(lesson.data_hora_solicitada),
      monthlyRescheduleCount:
        monthlyReschedules.find((entry) => {
          const lessonDate = new Date(lesson.data_hora)
          const lessonMonth = new Date(lessonDate.getFullYear(), lessonDate.getMonth(), 1)
            .toISOString()
            .split('T')[0]
          return entry.mes === lessonMonth
        })?.quantidade || 0,
      monthlyRescheduleLimit: remarcacaoLimitByContratoId[lesson.contrato_id] ?? null,
    }),
  }))
  const aulasComAnexosAssinados = await hydrateHomeworkAttachmentUrls(serviceSupabase, aulasComRegras)

  return (
    <div className="mx-auto max-w-6xl space-y-10 animate-fade-in pb-20">
      <PageHeader title="Aulas" description="Próximas aulas, histórico e materiais" />

      <div className="space-y-8">
        <Card className="glass-card overflow-hidden">
          <CardHeader className="border-b px-6 border-slate-200 bg-slate-50 py-4">
            <CardTitle className="text-base font-semibold text-slate-900">
              Progresso do contrato
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            {contratoAtual ? (
              <>
                <div className="space-y-2">
                  <p className="text-xs font-medium text-slate-400">
                    {contratoAtual?.planos?.descricao || 'Plano atual'}
                  </p>
                  <p className="text-2xl font-semibold tracking-tight text-slate-900">
                    {contratoAtual.aulas_dadas || 0}
                    <span className="ml-1 text-sm font-medium text-slate-400">
                      / {contratoAtual.aulas_totais || 0}
                    </span>
                  </p>
                  <p className="text-sm text-slate-500">
                    {contratoAtual.aulas_restantes || 0} aula(s) restante(s) no contrato atual.
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-400">
                    <span>Concluído</span>
                    <span>{progressPct}%</span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-4">
                    <p className="text-xs font-medium text-slate-400">Período</p>
                    <p className="mt-2 text-sm font-medium text-slate-900">
                      {formatDateOnly(contratoAtual.data_inicio)} -{' '}
                      {formatDateOnly(contratoAtual.data_fim)}
                    </p>
                  </div>

                  <div className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-medium text-slate-400">Remarcações</p>
                        <p className="mt-2 text-sm font-medium text-slate-900">
                          Até {currentMonthlyLimit} por mês no plano atual
                        </p>
                      </div>
                      <div className="rounded-lg bg-white px-3 py-2 text-right ring-1 ring-slate-100">
                        <p className="text-xs font-medium text-emerald-500">Disponíveis</p>
                        <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{currentMonthlyAvailable}</p>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between text-xs font-medium text-slate-400">
                      <span>Usadas no mês</span>
                      <span>
                        {currentMonthlyReschedules}/{currentMonthlyLimit}
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{
                          width: `${currentMonthlyLimit > 0 ? Math.min(100, (currentMonthlyReschedules / currentMonthlyLimit) * 100) : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 py-10 text-center text-sm text-slate-500">
                Nenhum contrato encontrado para exibir progresso.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="glass-card overflow-hidden">
          <CardHeader className="border-b px-8 border-slate-200 bg-slate-50 py-4">
            <CardTitle className="text-base font-semibold text-slate-900">
              Timeline de Aulas
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <AulasTimeline
              aulas={aulasComAnexosAssinados || []}
              isProfessor={false}
              showStudentName={false}
              showContractType={false}
              defaultFilter="upcoming"
            />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
