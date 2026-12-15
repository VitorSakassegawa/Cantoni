'use client'

import { Input } from '@/components/ui/input'
import PageHeader from '@/components/dashboard/PageHeader'
import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Search, RotateCcw, ChevronRight, History, Award, BookOpen, BrainCircuit, Calendar } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { requestNewPlacementTest, revokePlacementInvite } from '@/lib/actions/placement-test'
import type { PlacementAnswerRecord } from '@/lib/dashboard-types'
import { groupPlacementAnswersByModule, hasDetailedPlacementAnswers, summarizePlacementSkills } from '@/lib/placement-test-utils'
import ReactMarkdown from '@/components/ui/markdown'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'

const SKILL_LABELS: Record<string, string> = {
  grammar: 'Gramática',
  reading: 'Leitura',
  listening: 'Listening',
}

interface PlacementStudent {
  id: string
  full_name: string | null
  email: string | null
  cefr_level: string | null
  placement_test_completed: boolean | null
}

interface PlacementInvite {
  student_id: string
  status: string
  valid_from: string | null
  valid_until: string | null
  created_at: string
}

function describeInvite(invite: PlacementInvite, now = new Date()) {
  const from = invite.valid_from ? new Date(invite.valid_from) : null
  const until = invite.valid_until ? new Date(invite.valid_until) : null
  const fmt = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Sao_Paulo' })

  if (until && now.getTime() > until.getTime()) {
    return { label: 'Convite expirado', detail: `Janela encerrou em ${fmt(until)}`, expired: true, scheduled: false }
  }
  if (from && now.getTime() < from.getTime()) {
    return {
      label: 'Convite agendado',
      detail: until ? `Janela de ${fmt(from)} até ${fmt(until)}` : `Libera em ${fmt(from)}`,
      expired: false,
      scheduled: true,
    }
  }
  return {
    label: 'Convite ativo',
    detail: until ? `Válido até ${fmt(until)}` : 'Sem data de expiração',
    expired: false,
    scheduled: false,
  }
}

interface PlacementResult {
  id: string
  created_at: string
  cefr_level: string
  score: number
  total_questions: number
  insights: string | null
  answers: PlacementAnswerRecord[] | null
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Erro inesperado'
}

function getSelectedOptionLabel(answer: PlacementAnswerRecord) {
  if (!answer.options || typeof answer.selected !== 'number') {
    return `Opção ${answer.selected ?? '-'}`
  }

  return answer.options[answer.selected] ?? `Opção ${answer.selected}`
}

export default function ProfessorNivelamentoPage() {
  const [students, setStudents] = useState<PlacementStudent[]>([])
  const [invites, setInvites] = useState<Record<string, PlacementInvite>>({})
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selectedStudent, setSelectedStudent] = useState<PlacementStudent | null>(null)
  const [history, setHistory] = useState<PlacementResult[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [inviteFormOpen, setInviteFormOpen] = useState(false)
  const [inviteFrom, setInviteFrom] = useState('')
  const [inviteUntil, setInviteUntil] = useState('')
  const [savingInvite, setSavingInvite] = useState(false)
  const [confirmingRevoke, setConfirmingRevoke] = useState(false)

  const supabase = createClient()

  // Single loader shared by the initial mount and manual refreshes. `isActive`
  // guards against a setState after unmount when used from the mount effect.
  const loadStudentsAndInvites = useCallback(
    async (isActive: () => boolean = () => true) => {
      setLoading(true)
      const [{ data, error }, { data: inviteRows }] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, full_name, email, cefr_level, placement_test_completed')
          .eq('role', 'aluno')
          .order('full_name'),
        supabase
          .from('placement_invites')
          .select('student_id, status, valid_from, valid_until, created_at')
          .eq('status', 'pending'),
      ])

      if (!isActive()) return

      if (error) {
        toast.error('Erro ao carregar alunos')
      } else {
        setStudents((data as PlacementStudent[]) || [])
        const inviteMap: Record<string, PlacementInvite> = {}
        for (const invite of (inviteRows as PlacementInvite[]) || []) {
          inviteMap[invite.student_id] = invite
        }
        setInvites(inviteMap)
      }
      setLoading(false)
    },
    [supabase]
  )

  useEffect(() => {
    let active = true
    void loadStudentsAndInvites(() => active)
    return () => {
      active = false
    }
  }, [loadStudentsAndInvites])

  async function loadHistory(studentId: string) {
    setLoadingHistory(true)
    const { data, error } = await supabase
      .from('placement_results')
      .select('*')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false })

    if (error) {
      toast.error('Erro ao carregar histórico')
    } else {
      setHistory((data as PlacementResult[]) || [])
    }
    setLoadingHistory(false)
  }

  function openInviteForm() {
    setInviteFrom('')
    setInviteUntil('')
    setInviteFormOpen(true)
  }

  async function handleInvite(student: PlacementStudent) {
    setSavingInvite(true)
    try {
      // Date inputs give YYYY-MM-DD; open at local midnight, close at local end-of-day.
      const validFrom = inviteFrom ? new Date(`${inviteFrom}T00:00:00`).toISOString() : null
      const validUntil = inviteUntil ? new Date(`${inviteUntil}T23:59:59`).toISOString() : null
      await requestNewPlacementTest(student.id, { validFrom, validUntil })
      toast.success('Convite de novo teste criado!')
      setInviteFormOpen(false)
      void loadStudentsAndInvites()
    } catch (err: unknown) {
      toast.error(getErrorMessage(err))
    } finally {
      setSavingInvite(false)
    }
  }

  // Inline two-step confirm instead of window.confirm — the native dialog is
  // blocked in an installed iOS PWA (standalone), where this app runs.
  async function handleRevoke(student: PlacementStudent) {
    try {
      await revokePlacementInvite(student.id)
      toast.success('Convite revogado.')
      setConfirmingRevoke(false)
      void loadStudentsAndInvites()
    } catch (err: unknown) {
      toast.error(getErrorMessage(err))
    }
  }

  const filteredStudents = students.filter((student) => 
    student.full_name?.toLowerCase().includes(search.toLowerCase()) ||
    student.email?.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="max-w-7xl mx-auto space-y-8 animate-in fade-in">
      <PageHeader title="Nivelamento" description="Nível de cada aluno, histórico de testes e liberação de novos testes">
        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <Input
            type="text"
            placeholder="Buscar aluno"
            aria-label="Buscar aluno"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </PageHeader>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Student List */}
        <div className="lg:col-span-4 space-y-2 max-h-[700px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-slate-200">
          {loading ? (
            <div className="p-12 text-center bg-white rounded-xl border border-slate-100 italic text-slate-400">Carregando alunos...</div>
          ) : filteredStudents.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-xl border border-slate-100 italic text-slate-400">Nenhum aluno encontrado</div>
          ) : filteredStudents.map(student => (
            <button
              key={student.id}
              onClick={() => {
                setSelectedStudent(student)
                setConfirmingRevoke(false)
                loadHistory(student.id)
              }}
              className={`w-full text-left px-4 py-3 rounded-lg border transition-colors flex items-center justify-between group ${
                selectedStudent?.id === student.id 
                  ? 'border-blue-200 bg-blue-50 text-blue-700' 
                  : 'bg-white border-slate-100 text-slate-600 hover:border-blue-200'
              }`}
            >
              <div className="space-y-1">
                <p className="font-medium text-sm">{student.full_name}</p>
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-md ${
                    selectedStudent?.id === student.id ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500'
                  }`}>
                    {student.cefr_level || 'A1'}
                  </span>
                  {invites[student.id] ? (
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-md flex items-center gap-1 ${
                      describeInvite(invites[student.id]).expired
                        ? 'text-slate-400 bg-slate-100'
                        : describeInvite(invites[student.id]).scheduled
                          ? 'text-blue-500 bg-blue-50'
                          : 'text-emerald-600 bg-emerald-50'
                    }`}>
                      <Calendar className="w-2.5 h-2.5" /> {describeInvite(invites[student.id]).label}
                    </span>
                  ) : !student.placement_test_completed && (
                    <span className="text-xs font-medium text-amber-500 bg-amber-50 px-2 py-0.5 rounded-md flex items-center gap-1">
                      <RotateCcw className="w-2.5 h-2.5" /> Pendente
                    </span>
                  )}
                </div>
              </div>
              <ChevronRight className={`w-4 h-4 transition-transform ${selectedStudent?.id === student.id ? 'translate-x-1' : 'text-slate-300'}`} />
            </button>
          ))}
        </div>

        {/* Details Area */}
        <div className="lg:col-span-8">
          {!selectedStudent ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
              <h2 className="text-base font-semibold text-slate-900">Selecione um aluno</h2>
              <p className="mt-1 text-sm text-slate-600">O histórico de testes aparece aqui.</p>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-100 overflow-hidden animate-in zoom-in-95">
              {/* Profile Bar */}
              <div className="border-b border-slate-200 p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="relative z-10 space-y-2">
                  <h2 className="text-xl font-semibold tracking-tight text-slate-900">{selectedStudent.full_name}</h2>
                  <p className="text-slate-600 text-sm">{selectedStudent.email}</p>
                </div>
                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="text-right sm:mr-2">
                    <p className="text-sm text-slate-600">Nível atual</p>
                    <p className="text-2xl font-semibold text-slate-900">{selectedStudent.cefr_level || 'A1'}</p>
                  </div>
                  {invites[selectedStudent.id] ? (
                    <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                      <div>
                        <p className="text-xs font-medium text-emerald-700">
                          {describeInvite(invites[selectedStudent.id]).label}
                        </p>
                        <p className="text-xs text-slate-600">
                          {describeInvite(invites[selectedStudent.id]).detail}
                        </p>
                      </div>
                      {confirmingRevoke ? (
                        <div className="flex items-center gap-2">
                          <Button
                            onClick={() => handleRevoke(selectedStudent)}
                            className="h-10 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-medium text-xs"
                          >
                            Confirmar
                          </Button>
                          <Button
                            onClick={() => setConfirmingRevoke(false)}
                            variant="outline"
                          >
                            Cancelar
                          </Button>
                        </div>
                      ) : (
                        <Button
                          onClick={() => setConfirmingRevoke(true)}
                          variant="outline"
                        >
                          Revogar
                        </Button>
                      )}
                    </div>
                  ) : (
                    <Button
                      onClick={openInviteForm}
                      variant="outline"
                    >
                      <RotateCcw className="w-4 h-4 text-blue-400" />
                      Convidar para Re-nivelamento
                    </Button>
                  )}
                </div>
              </div>

              {/* History & Insights */}
              <div className="p-10 space-y-10">
                <div className="flex items-center gap-3">
                  <History className="w-5 h-5 text-blue-600" />
                  <h3 className="text-lg font-medium text-slate-900 tracking-tight">Histórico de Mapeamentos</h3>
                </div>

                {loadingHistory ? (
                  <div className="py-20 text-center text-slate-400 ">Consultando o histórico...</div>
                ) : history.length === 0 ? (
                  <div className="py-20 text-center text-slate-400 bg-slate-50 rounded-xl border border-slate-100 border-dashed">
                    <History className="w-12 h-12 mx-auto mb-4 opacity-20" />
                    Este aluno ainda não realizou nenhum teste.
                  </div>
                ) : (
                  <div className="space-y-8">
                    {history.map((test, index) => {
                      const detailedAnswers = test.answers ?? []
                      const hasDetailedAnswers = hasDetailedPlacementAnswers(detailedAnswers)
                      const skillSummary = summarizePlacementSkills(detailedAnswers)

                      return (
                      <div key={test.id} className="relative pl-10 group">
                        {/* Timeline line */}
                        {index < history.length - 1 && (
                          <div className="absolute left-[19px] top-10 bottom-[-40px] w-0.5 bg-slate-100 group-last:hidden" />
                        )}
                        
                        {/* Dot */}
                        <div className="absolute left-0 top-1.5 w-10 h-10 rounded-full bg-white border border-slate-100 flex items-center justify-center z-10 group-hover:border-blue-400 transition-colors">
                          <Award className={`w-5 h-5 ${index === 0 ? 'text-blue-600' : 'text-slate-300'}`} />
                        </div>

                        <div className="space-y-6">
                          {/* Test Header */}
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div className="space-y-1">
                              <p className="text-xs font-medium text-blue-500 flex items-center gap-2">
                                <Calendar className="w-3 h-3" />
                                {new Date(test.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' })}
                              </p>
                              <div className="flex items-center gap-3">
                                <h4 className="text-2xl font-semibold text-slate-800 tracking-tight">CEFR {test.cefr_level}</h4>
                                <span className="text-xs font-medium text-slate-400 bg-slate-100 px-3 py-1 rounded-full italic">
                                  {test.score}/{test.total_questions} pontos
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* AI Insight Card */}
                          <div className="bg-blue-50/50 p-8 rounded-xl border border-blue-100 relative overflow-hidden group/card">
                            <div className="flex items-center gap-2 mb-4 text-blue-700">
                              <BrainCircuit className="w-4 h-4" />
                              <p className="text-xs font-medium">Insights da IA Pedagógica</p>
                            </div>
                            <div className="prose prose-sm prose-indigo max-w-none text-slate-600 leading-relaxed markdown-insights">
                              <ReactMarkdown>
                                {test.insights || '*Nenhum insight disponível para este teste.*'}
                              </ReactMarkdown>
                            </div>
                          </div>

                          {/* Per-skill breakdown (computed from module-tagged answers) */}
                          {skillSummary.length > 0 && (
                            <div className="grid gap-3 sm:grid-cols-3">
                              {skillSummary.map((skill) => (
                                <div key={skill.module} className="rounded-lg border border-slate-100 bg-white px-4 py-3">
                                  <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                                    <span>{SKILL_LABELS[skill.module] || skill.module}</span>
                                    <span className="text-slate-400">{skill.score}/{skill.total}</span>
                                  </div>
                                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                                    <div className="h-full rounded-full bg-blue-500" style={{ width: `${Math.round(skill.ratio * 100)}%` }} />
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Detailed Q&A Breakdown */}
                          {hasDetailedAnswers && (
                            <div className="pt-4 space-y-4">
                              <h4 className="text-sm font-medium text-slate-800 flex items-center gap-2">
                                <BookOpen className="w-4 h-4 text-blue-500" />
                                Detalhamento de Questões ({detailedAnswers.length})
                              </h4>
                              <div className="space-y-5 max-h-[400px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-slate-200">
                                {groupPlacementAnswersByModule(detailedAnswers).map((group) => (
                                <div key={group.module} className="space-y-3">
                                  <p className="text-xs font-medium text-blue-500 pt-1">
                                    {SKILL_LABELS[group.module] || 'Outras questões'}
                                    <span className="ml-2 text-slate-400 normal-case font-medium">
                                      {group.items.filter((a) => a.correct).length}/{group.items.length} corretas
                                    </span>
                                  </p>
                                  <div className="grid grid-cols-1 gap-3">
                                {group.items.map((ans, idx) => (
                                  <div key={idx} className={`p-5 rounded-xl border ${ans.correct ? 'bg-emerald-50/50 border-emerald-100' : 'bg-rose-50/50 border-rose-100'} text-sm`}>
                                    <div className="flex items-start gap-3">
                                      <span className={`flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold text-white ${ans.correct ? 'bg-emerald-700' : 'bg-rose-600'} mt-0.5`}>
                                        {idx + 1}
                                      </span>
                                      <div className="space-y-3 flex-1">
                                        <p className="font-medium text-slate-800 leading-snug">{ans.question}</p>
                                        <div className="space-y-1.5 bg-white/60 p-3 rounded-lg">
                                          <p className={`text-xs font-semibold ${ans.correct ? 'text-emerald-700' : 'text-rose-700'}`}>
                                            <span className="opacity-70 font-medium text-xs mr-2">Aluno marcou:</span> 
                                            {getSelectedOptionLabel(ans)}
                                          </p>
                                          {!ans.correct && typeof ans.correctAnswer === 'number' && ans.options && (
                                            <p className="text-xs font-semibold text-emerald-700">
                                              <span className="opacity-70 font-medium text-xs mr-2">Correta:</span> 
                                              {ans.options[ans.correctAnswer]}
                                            </p>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                                  </div>
                                </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {detailedAnswers.length > 0 && !hasDetailedAnswers && (
                            <div className="pt-4">
                              <div className="p-5 rounded-xl border border-slate-100 bg-slate-50 text-sm text-slate-500">
                                Este registro é antigo e não possui o detalhamento completo das respostas do aluno. Os novos testes voltaram a salvar perguntas, opções e resposta marcada.
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )})}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Invite creation modal: optional validity window for the new test */}
      {selectedStudent && (
        <Dialog open={inviteFormOpen} onOpenChange={(open) => !savingInvite && setInviteFormOpen(open)}>
          <DialogContent className="w-full max-w-md space-y-6 rounded-xl border border-slate-100 bg-white p-10">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 bg-blue-50 text-blue-600 px-3 py-1 rounded-full text-xs font-medium border border-blue-100">
                <Calendar className="w-3 h-3" /> Convite de Re-nivelamento
              </div>
              <DialogTitle className="text-xl font-semibold text-slate-900 tracking-tight">{selectedStudent.full_name}</DialogTitle>
              <p className="text-sm text-slate-500">
                Defina uma janela de validade (opcional). Sem datas, o convite vale até ser usado ou revogado.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-500" htmlFor="invite-from">Liberar a partir de</label>
                <input
                  id="invite-from"
                  type="date"
                  value={inviteFrom}
                  onChange={(e) => setInviteFrom(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg bg-white border border-slate-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none transition-colors font-medium text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-500" htmlFor="invite-until">Válido até</label>
                <input
                  id="invite-until"
                  type="date"
                  value={inviteUntil}
                  min={inviteFrom || undefined}
                  onChange={(e) => setInviteUntil(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg bg-white border border-slate-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none transition-colors font-medium text-sm"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                onClick={() => setInviteFormOpen(false)}
                disabled={savingInvite}
                className="h-12 px-6 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-medium text-sm"
              >
                Cancelar
              </Button>
              <Button
                onClick={() => handleInvite(selectedStudent)}
                disabled={savingInvite}
                className="h-12 px-6 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                {savingInvite ? 'Criando...' : 'Criar convite'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
