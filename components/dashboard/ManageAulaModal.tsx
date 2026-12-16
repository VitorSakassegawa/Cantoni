'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { updateLessonHomework } from '@/lib/actions/homework'
import { extractVisibleLessonNotes, hasImportedTranscript, looksLikePastedTranscript } from '@/lib/lesson-notes'
import { getLessonNotes } from '@/lib/actions/lesson-texts'
import { concluirAula, marcarFalta } from '@/lib/actions/aulas'
import { enviarResumoAI, getAIAnalysisV2 } from '@/lib/actions/ai-summary'
import { BookOpen, Link as LinkIcon, Video, CheckCircle2, Send, Loader2, AlertTriangle } from 'lucide-react'
import type { LessonAnalysisResult, TimelineAula } from '@/lib/dashboard-types'

type HomeworkType = 'regular' | 'esl_brains' | 'evolve'

type LessonModalData = TimelineAula & {
  homework_due_date?: string | null
  class_notes?: string | null
}

type LessonFormData = {
  homework: string
  homework_type: HomeworkType
  homework_link: string
  homework_due_date: string
  meet_link: string
  has_homework: boolean
  class_notes: string
}

interface Props {
  aula: LessonModalData
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

function getReadableError(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) {
    return error.message
  }
  return fallback
}

export default function ManageAulaModal({ aula, open, onOpenChange, onSuccess }: Props) {
  const [loading, setLoading] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [confirmConcluir, setConfirmConcluir] = useState(false)
  const [confirmFalta, setConfirmFalta] = useState(false)
  const [markingFalta, setMarkingFalta] = useState(false)
  const [summarizing, setSummarizing] = useState(false)
  const [formData, setFormData] = useState<LessonFormData>({
    homework: aula.homework || '',
    homework_type: aula.homework_type || 'regular',
    homework_link: aula.homework_link || '',
    homework_due_date: aula.homework_due_date ? aula.homework_due_date.split('T')[0] : '',
    meet_link: aula.meet_link || '',
    has_homework: aula.has_homework ?? true,
    class_notes: aula.has_transcript ? '' : aula.class_notes || '',
  })
  // The list carries no transcript. Until the full notes arrive they can be neither
  // edited nor saved, otherwise saving would erase the transcript.
  const [notesReady, setNotesReady] = useState(!aula.has_transcript)
  const [notesFailed, setNotesFailed] = useState(false)

  useEffect(() => {
    if (!open || notesReady) return
    let active = true
    getLessonNotes(aula.id).then(
      (notes) => {
        if (!active) return
        setFormData((previous) => ({ ...previous, class_notes: notes }))
        setNotesFailed(false)
        setNotesReady(true)
      },
      () => active && setNotesFailed(true)
    )
    return () => {
      active = false
    }
  }, [open, notesReady, aula.id])

  const [aiResult, setAiResult] = useState<LessonAnalysisResult | null>(null)
  const [editedSummaryPt, setEditedSummaryPt] = useState('')
  const [editedSummaryEn, setEditedSummaryEn] = useState('')

  const notesHint = useMemo(() => {
    if (hasImportedTranscript(formData.class_notes)) {
      return extractVisibleLessonNotes(formData.class_notes)
        ? 'A transcrição só aparece para você. O aluno vê as notas escritas acima dela.'
        : 'A transcrição só aparece para você.'
    }
    if (looksLikePastedTranscript(formData.class_notes)) {
      return 'Este texto parece uma transcrição, então só aparece para você.'
    }
    return 'O aluno vê estas notas nos detalhes da aula. Se você colar uma transcrição, ela só aparece para você.'
  }, [formData.class_notes])

  const homeworkHint = useMemo(() => {
    if (!formData.has_homework) return 'Esta aula ficará registrada sem tarefa.'
    if (formData.homework_type === 'evolve') return 'Inclua o link do Cambridge One quando houver workbook.'
    if (formData.homework_type === 'esl_brains') return 'Você pode complementar com um anexo ou imagem da atividade.'
    return 'Use este campo para orientar claramente o aluno sobre o que precisa ser feito.'
  }, [formData.has_homework, formData.homework_type])

  async function handleSave() {
    setLoading(true)
    try {
      const { class_notes, ...fields } = formData
      const { success } = await updateLessonHomework(aula.id, notesReady ? { ...fields, class_notes } : fields)
      if (success) {
        toast.success('Aula atualizada!')
        onSuccess?.()
        onOpenChange(false)
      }
    } catch (error) {
      toast.error(getReadableError(error, 'Erro ao atualizar aula.'))
    } finally {
      setLoading(false)
    }
  }

  async function doConcluir() {
    setCompleting(true)
    try {
      const { success, xpAwarded } = await concluirAula(aula.id)
      if (success) {
        toast.success(`Aula concluída com sucesso! +${xpAwarded} XP na Jornada do aluno.`)
        onSuccess?.()
        onOpenChange(false)
      }
    } catch (error) {
      toast.error(getReadableError(error, 'Erro ao concluir aula.'))
    } finally {
      setCompleting(false)
      setConfirmConcluir(false)
    }
  }

  async function doFalta() {
    setMarkingFalta(true)
    try {
      const { success } = await marcarFalta(aula.id)
      if (success) {
        toast.success('Falta registrada. 1 crédito foi descontado do plano.')
        onSuccess?.()
        onOpenChange(false)
      }
    } catch (error) {
      toast.error(getReadableError(error, 'Erro ao registrar falta.'))
    } finally {
      setMarkingFalta(false)
      setConfirmFalta(false)
    }
  }

  async function handleAI() {
    if (!formData.class_notes.trim()) return

    setSummarizing(true)
    try {
      const result = (await getAIAnalysisV2(aula.id, formData.class_notes)) as LessonAnalysisResult
      setAiResult(result)

      if (result.homework && result.homework !== 'Not defined') {
        setFormData((previous) => ({
          ...previous,
          homework: result.homework || previous.homework,
          has_homework: true,
        }))
      }

      if (result.due_date) {
        setFormData((previous) => ({ ...previous, homework_due_date: result.due_date || '' }))
      }

      setEditedSummaryPt(result.summary_pt)
      setEditedSummaryEn(result.summary_en)
      toast.success('Análise concluída! O resumo e o homework sugerido foram preparados.')
    } catch (error) {
      toast.error(getReadableError(error, 'Ocorreu um erro na análise de IA.'))
    } finally {
      setSummarizing(false)
    }
  }

  async function handleSendSummary() {
    if (!aiResult) return

    setSummarizing(true)
    try {
      const { success, error } = await enviarResumoAI(
        aula.id,
        { pt: editedSummaryPt, en: editedSummaryEn },
        aiResult.vocabulary,
        aiResult.skill_scores
      )

      if (!success) {
        toast.error(error || 'Erro ao enviar resumo.')
        return
      }

      toast.success('Resumo enviado com sucesso para o aluno!')
      setAiResult(null)
    } catch (error) {
      toast.error(getReadableError(error, 'Erro ao processar o envio do resumo.'))
    } finally {
      setSummarizing(false)
    }
  }

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px] rounded-xl border-none p-0 overflow-hidden flex flex-col max-h-[85vh] bg-white">
        <div className="p-6 sm:p-10 space-y-8 overflow-y-auto overflow-x-hidden relative">
          <DialogHeader>
            <DialogTitle className="text-2xl font-semibold text-slate-900 tracking-tight flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
                <BookOpen className="w-5 h-5" />
              </div>
              Gerenciar aula
            </DialogTitle>
            <DialogDescription className="text-slate-500 text-base">
              Organize links, conteúdo e tarefas desta aula antes de compartilhar com o aluno.
            </DialogDescription>
          </DialogHeader>

          {aula.status !== 'dada' && aula.status !== 'falta' && aula.status !== 'finalizado' ? (
            <div className="bg-emerald-50 border border-emerald-100 p-6 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 group animate-in slide-in-from-top-2">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-lg bg-white text-emerald-600 flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-medium text-emerald-700">
                    A aula já aconteceu?
                  </p>
                  <p className="text-xs font-medium text-emerald-800/70">
                    Marque como concluída para atualizar os créditos do aluno.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  onClick={() => setConfirmFalta(true)}
                  disabled={completing || markingFalta}
                  variant="ghost"
                  className="text-amber-700 hover:bg-amber-50 font-medium text-sm px-4 h-12 rounded-lg border border-amber-200 transition-colors"
                >
                  {markingFalta ? 'Processando...' : 'Faltou'}
                </Button>
                <Button
                  onClick={() => setConfirmConcluir(true)}
                  disabled={completing || markingFalta}
                  className="bg-emerald-700 hover:bg-emerald-800 text-white font-medium text-sm px-6 h-12 rounded-lg transition-colors"
                >
                  {completing ? 'Processando...' : 'Concluir aula'}
                </Button>
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-6 py-2">
            <div className="space-y-3">
              <Label htmlFor="meet-link" className="text-sm font-medium text-slate-700">
                Link do Google Meet
              </Label>
              <div className="relative group">
                <Video className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-hover:text-blue-500 transition-colors" />
                <Input
                  id="meet-link"
                  className="h-12 pl-12 rounded-lg border-slate-100 bg-slate-50 focus:ring-blue-500 font-medium"
                  value={formData.meet_link}
                  onChange={(event) =>
                    setFormData((previous) => ({ ...previous, meet_link: event.target.value }))
                  }
                  placeholder="https://meet.google.com/..."
                />
              </div>
            </div>

            <div className="space-y-3 p-6 bg-slate-50 rounded-xl border border-slate-100">
              <div className="flex items-center justify-between mb-2">
                <Label htmlFor="class-notes" className="text-xs font-medium text-blue-600 pl-1">
                  Notas da aula / pontos-chave
                </Label>
              </div>
              <Textarea
                id="class-notes"
                className="min-h-[120px] rounded-lg border-blue-100 bg-white focus:ring-blue-500 text-sm placeholder:text-slate-300"
                value={formData.class_notes}
                disabled={!notesReady}
                onChange={(event) =>
                  setFormData((previous) => ({ ...previous, class_notes: event.target.value }))
                }
                placeholder={
                  notesReady
                    ? 'O que foi discutido hoje? Tópicos principais, erros comuns, novas palavras...'
                    : notesFailed
                      ? ''
                      : 'Carregando a transcrição...'
                }
              />
              {notesReady ? (
                <p className="text-xs text-slate-500">{notesHint}</p>
              ) : null}
              {notesFailed && !notesReady ? (
                <p role="alert" className="text-xs text-red-700">
                  Não foi possível carregar a transcrição. Feche e abra de novo para editar as notas. Salvar agora não
                  altera o que já está guardado.
                </p>
              ) : null}
              <div className="flex justify-end pt-2 gap-2">
                {aiResult ? (
                  <div className="w-full space-y-4 animate-in fade-in slide-in-from-top-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="summary-pt" className="text-xs font-medium text-blue-400">
                          Resumo em português
                        </Label>
                        <Textarea
                          id="summary-pt"
                          className="min-h-[200px] text-xs leading-relaxed rounded-lg border-blue-100"
                          value={editedSummaryPt}
                          onChange={(event) => setEditedSummaryPt(event.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="summary-en" className="text-xs font-medium text-blue-400">
                          English summary
                        </Label>
                        <Textarea
                          id="summary-en"
                          className="min-h-[200px] text-xs leading-relaxed rounded-lg border-blue-100"
                          value={editedSummaryEn}
                          onChange={(event) => setEditedSummaryEn(event.target.value)}
                        />
                      </div>
                    </div>

                    {aiResult.vocabulary.length > 0 ? (
                      <div className="p-4 bg-slate-50 rounded-lg border border-slate-100">
                        <Label className="mb-2 block text-xs font-medium text-slate-400">
                          Vocabulário extraído
                        </Label>
                        <div className="flex flex-wrap gap-2">
                          {aiResult.vocabulary.map((entry) => (
                            <Badge
                              key={`${entry.word}-${entry.translation}`}
                              variant="outline"
                              className="bg-white text-slate-600 border-slate-200 font-medium text-xs py-1"
                            >
                              {entry.word} <span className="mx-1 opacity-40">→</span> {entry.translation}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    <div className="flex justify-end gap-2">
                      <Button
                        variant="outline"
                        onClick={() => setAiResult(null)}
                        className="text-xs font-medium h-9 rounded-lg"
                      >
                        Descartar
                      </Button>
                      <Button
                        onClick={() => void handleSendSummary()}
                        disabled={summarizing || loading}
                        className="bg-emerald-700 text-white font-medium text-xs h-9 rounded-lg gap-2 hover:bg-emerald-800 transition-colors"
                      >
                        {summarizing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                        {summarizing ? 'Enviando...' : 'Revisado: enviar resumo'}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    onClick={() => void handleAI()}
                    disabled={!formData.class_notes.trim() || summarizing || loading}
                    className="bg-blue-600 text-white font-medium text-xs h-9 rounded-lg gap-2 hover:bg-blue-700 transition-colors"
                  >
                    {summarizing ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                    Analisar aula com IA
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-4 bg-slate-50 p-6 rounded-xl border border-slate-100/50">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label className="text-sm font-medium text-slate-700">
                    Tarefa / homework
                  </Label>
                  <p className="text-xs font-medium text-slate-400/70 pl-1">
                    Esta aula terá tarefa de casa?
                  </p>
                </div>
                <div className="flex bg-white p-1 rounded-lg border border-slate-100">
                  <button
                    onClick={() => setFormData((previous) => ({ ...previous, has_homework: true }))}
                    className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors ${
                      formData.has_homework
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-slate-600'
                    }`}
                  >
                    Sim
                  </button>
                  <button
                    onClick={() => setFormData((previous) => ({ ...previous, has_homework: false }))}
                    className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors ${
                      !formData.has_homework
                        ? 'bg-slate-200 text-slate-700'
                        : 'text-slate-400 hover:text-slate-600'
                    }`}
                  >
                    Não
                  </button>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                <p className="text-xs leading-snug text-slate-500">{homeworkHint}</p>
              </div>

              {formData.has_homework ? (
                <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                  <Textarea
                    className="min-h-[100px] rounded-lg border-slate-100 bg-white focus:ring-blue-500"
                    value={formData.homework}
                    onChange={(event) =>
                      setFormData((previous) => ({ ...previous, homework: event.target.value }))
                    }
                    placeholder="Ex.: Ler o capítulo 3 e fazer os exercícios 1 a 4."
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-3">
                      <Label htmlFor="homework-type" className="text-sm font-medium text-slate-700">
                        Tipo de tarefa
                      </Label>
                      <select
                        id="homework-type"
                        value={formData.homework_type}
                        onChange={(event) =>
                          setFormData((previous) => ({
                            ...previous,
                            homework_type: event.target.value as HomeworkType,
                          }))
                        }
                        className="h-12 w-full rounded-lg border border-slate-100 bg-white font-medium text-xs px-4"
                      >
                        <option value="regular">Regular / LMS</option>
                        <option value="esl_brains">ESL Brains (upload de anexo)</option>
                        <option value="evolve">Cambridge Evolve (workbook)</option>
                      </select>
                    </div>

                    <div className="space-y-3">
                      <Label htmlFor="homework-due-date" className="text-sm font-medium text-slate-700">
                        Data de entrega
                      </Label>
                      <Input
                        id="homework-due-date"
                        type="date"
                        className="h-12 rounded-lg border-slate-100 bg-white font-medium text-xs"
                        value={formData.homework_due_date}
                        onChange={(event) =>
                          setFormData((previous) => ({
                            ...previous,
                            homework_due_date: event.target.value,
                          }))
                        }
                      />
                    </div>
                  </div>

                  {formData.homework_type === 'evolve' ? (
                    <div className="space-y-3 animate-in fade-in slide-in-from-top-1">
                      <Label htmlFor="homework-link" className="text-xs font-medium text-blue-600 pl-1">
                        Link do Cambridge workbook
                      </Label>
                      <div className="relative group">
                        <LinkIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-400" />
                        <Input
                          id="homework-link"
                          className="h-12 pl-12 rounded-lg border-blue-100 bg-blue-50/30 focus:ring-blue-500 font-medium text-xs"
                          value={formData.homework_link}
                          onChange={(event) =>
                            setFormData((previous) => ({
                              ...previous,
                              homework_link: event.target.value,
                            }))
                          }
                          placeholder="https://www.cambridgeone.org/..."
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          <DialogFooter className="flex-col sm:flex-row gap-3 pt-6 border-t border-slate-100">
            <Button
              variant="ghost"
              className="h-11 px-8 rounded-lg font-medium text-sm text-slate-400 hover:bg-slate-50 transition-colors flex-1"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              className="h-11 px-10 rounded-lg lms-gradient text-white font-medium text-sm transition-colors flex-[1.5]"
              onClick={() => void handleSave()}
              disabled={loading}
            >
              {loading ? 'Salvando...' : 'Salvar alterações'}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>

    <Dialog open={confirmFalta} onOpenChange={setConfirmFalta}>
      <DialogContent className="sm:max-w-[440px] rounded-xl border-none bg-white">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold text-slate-900">Registrar falta do aluno?</DialogTitle>
          <DialogDescription className="text-sm text-slate-500">
            O aluno não compareceu? Isso registra a falta e desconta 1 crédito do plano (mesma regra do cancelamento em cima da hora). Esta ação não pode ser desfeita.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-3 sm:gap-2">
          <Button
            variant="ghost"
            onClick={() => setConfirmFalta(false)}
            disabled={markingFalta}
            className="rounded-lg font-medium text-slate-500 hover:bg-slate-50"
          >
            Cancelar
          </Button>
          <Button
            onClick={() => void doFalta()}
            disabled={markingFalta}
            className="rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-medium gap-2"
          >
            {markingFalta ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <AlertTriangle className="h-4 w-4" aria-hidden="true" />}
            {markingFalta ? 'Processando...' : 'Confirmar falta'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog open={confirmConcluir} onOpenChange={setConfirmConcluir}>
      <DialogContent className="sm:max-w-[440px] rounded-xl border-none bg-white">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold text-slate-900">Concluir esta aula?</DialogTitle>
          <DialogDescription className="text-sm text-slate-500">
            Isso marcará a aula como dada e descontará 1 crédito do plano do aluno. Esta ação não pode ser desfeita.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-3 sm:gap-2">
          <Button
            variant="ghost"
            onClick={() => setConfirmConcluir(false)}
            disabled={completing}
            className="rounded-lg font-medium text-slate-500 hover:bg-slate-50"
          >
            Cancelar
          </Button>
          <Button
            onClick={() => void doConcluir()}
            disabled={completing}
            className="rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-medium gap-2"
          >
            {completing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
            {completing ? 'Processando...' : 'Confirmar conclusão'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  )
}
