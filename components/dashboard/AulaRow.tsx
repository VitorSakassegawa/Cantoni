'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatDateTime, formatDateOnly } from '@/lib/utils'

import type { StatusAula } from '@/lib/types'
import type { TimelineAula } from '@/lib/dashboard-types'
import { Video, RotateCcw, X, AlertCircle, Settings2, Upload, FileCheck, ExternalLink, Paperclip, Clock, ChevronDown, ChevronUp, NotebookText, FileText } from 'lucide-react'

import ManageAulaModal from './ManageAulaModal'
import RescheduleCalendar from './RescheduleCalendar'
import ReviewRescheduleModal from './ReviewRescheduleModal'
import { uploadHomeworkImage } from '@/lib/actions/homework'
import ReactMarkdown from '@/components/ui/markdown'
import remarkGfm from 'remark-gfm'
import { Sparkles } from 'lucide-react'
import { extractVisibleLessonNotes } from '@/lib/lesson-notes'
import { stripTeacherOnlySections } from '@/lib/lesson-summary-filter'

import { toast } from 'sonner'
import { cancelarAula, remarcarAula, solicitarRemarcacao } from '@/lib/actions/aulas'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select } from "@/components/ui/select"
import { format } from 'date-fns'
import { Eye, HelpCircle } from 'lucide-react'

function VocabularyCard({ word, translation, example }: { word: string, translation: string, example?: string }) {
  const [revealed, setRevealed] = useState(false)

  return (
    <div 
      onClick={() => setRevealed(true)}
      className={`p-4 rounded-2xl border transition-all cursor-pointer relative overflow-hidden group ${
        revealed 
          ? 'bg-white border-slate-200 shadow-sm' 
          : 'bg-slate-50 border-slate-100 hover:border-amber-200 hover:bg-amber-50/30'
      }`}
    >
      <div className="flex flex-col gap-1">
        <span className="text-xs font-black uppercase tracking-widest text-slate-400">Palavra/Expressão</span>
        <span className="text-sm font-bold text-slate-900">{word}</span>
      </div>

      <div className="mt-4 flex flex-col gap-1">
        <span className="text-xs font-black uppercase tracking-widest text-slate-400">Significado</span>
        {revealed ? (
          <div className="animate-in fade-in slide-in-from-top-1 duration-300">
            <span className="text-sm font-medium text-emerald-600 italic">&quot;{translation}&quot;</span>
            {example && (
              <p className="text-xs text-slate-500 mt-2 leading-relaxed bg-slate-50 p-2 rounded-lg border border-slate-100 italic">
                {example}
              </p>
            )}
            <Badge variant="outline" className="mt-3 bg-red-50 text-red-600 border-red-100 text-[11px] font-black uppercase px-1.5 py-0">
              Não sabia esta
            </Badge>
          </div>
        ) : (
          <div className="h-10 flex items-center gap-2 text-slate-300 group-hover:text-amber-400 transition-colors">
            <Eye className="w-4 h-4" />
            <span className="text-xs font-black uppercase tracking-widest">Clique para revelar</span>
          </div>
        )}
      </div>
      
      {!revealed && (
        <div className="absolute top-2 right-2 opacity-20">
          <HelpCircle className="w-4 h-4 text-slate-400" />
        </div>
      )}
    </div>
  )
}

interface Props {
  aula: TimelineAula
  index: number
  isProfessor?: boolean
  studentName?: string
  showStudentName?: boolean
  showContractType?: boolean
}

type BadgeVariant = 'secondary' | 'default' | 'success' | 'outline' | 'warning' | 'destructive'

const STATUS_BADGE: Record<StatusAula, BadgeVariant> = {
  agendada: 'secondary',
  confirmada: 'default',
  dada: 'success',
  falta: 'destructive',
  finalizado: 'success',
  cancelada: 'outline',
  remarcada: 'warning',
  pendente_remarcacao: 'warning',
  pendente_remarcacao_rejeitada: 'destructive',
}

const HORARIOS_DISPONIVEIS = [
  '07:00' ,'08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00', '21:00'
]

export default function AulaRow({ 
  aula, 
  index, 
  isProfessor, 
  studentName, 
  showStudentName = false, 
  showContractType = false 
}: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const lesson = aula
  const [status, setStatus] = useState<StatusAula>(aula.status)
  const [dataHoraSolicitada, setDataHoraSolicitada] = useState<string | null>(aula.data_hora_solicitada || null)
  const [loading, setLoading] = useState(false)
  const [showRemarkModal, setShowRemarkModal] = useState(false)
  const [showCancelModal, setShowCancelModal] = useState(false)
  const [showManageModal, setShowManageModal] = useState(false)
  const [selectedDate, setSelectedDate] = useState<Date | null>(null)
  const [selectedTime, setSelectedTime] = useState('18:00')
  const [uploading, setUploading] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)
  const [showReviewModal, setShowReviewModal] = useState(false)
  const [showAIModal, setShowAIModal] = useState(false)
  const [showLessonDetailsModal, setShowLessonDetailsModal] = useState(false)
  const [summaryLang, setSummaryLang] = useState<'pt' | 'en'>('pt')
  const visibleClassNotes = extractVisibleLessonNotes(lesson.class_notes)
  const hasLessonDetails = Boolean(
    lesson.homework ||
      visibleClassNotes ||
      lesson.homework_due_date ||
      (lesson.vocabulary_json && lesson.vocabulary_json.length > 0)
  )

  useEffect(() => {
    const aulaIdParam = searchParams.get('aulaId')
    if (aulaIdParam === aula.id.toString()) {
      if (status === 'pendente_remarcacao' && isProfessor && aula.data_hora_solicitada) {
        const d = new Date(aula.data_hora_solicitada)
        setSelectedDate(d)
        setSelectedTime(format(d, 'HH:mm'))
        setShowReviewModal(true)
      }
    }
  }, [searchParams, aula.id, status, isProfessor, aula.data_hora_solicitada])

  const canCancel = ['agendada', 'confirmada'].includes(status)
  const canRemark = ['agendada', 'confirmada', 'cancelada', 'pendente_remarcacao', 'pendente_remarcacao_rejeitada'].includes(status)
  const hasActionButtons =
    isProfessor ||
    canCancel ||
    (canRemark && (status !== 'pendente_remarcacao' || !aula.data_hora_solicitada))
  const remarkBlockReason = !isProfessor ? aula.remarkBlockReason || null : null

  function getFriendlyRemarkError(message?: string) {
    if (!message) return 'Não foi possível processar a remarcação.'
    if (message.toLowerCase().includes('limite') && message.toLowerCase().includes('remarca')) {
      return 'Você já usou sua remarcação disponível neste mês para este contrato.'
    }
    return message
  }

  async function handleCancel() {
    setLoading(true)
    try {
      const res = await cancelarAula(aula.id)
      if (res.success) {
        setStatus(res.status as StatusAula)
        toast.success(res.status === 'cancelada' ? 'Aula cancelada!' : 'Aula contabilizada como dada.')
        setShowCancelModal(false)
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao cancelar aula')
    } finally {
      setLoading(false)
    }
  }

  async function handleRemark() {
    if (remarkBlockReason) {
      toast.error(remarkBlockReason)
      return
    }

    if (!selectedDate) return toast.error('Selecione uma data no calendário')
    
    // Combining date and time
    const [hours, minutes] = selectedTime.split(':')
    const finalDate = new Date(selectedDate)
    finalDate.setHours(parseInt(hours), parseInt(minutes), 0, 0)
    
    const novaDataStr = finalDate.toISOString()

    setLoading(true)
    try {
      if (isProfessor) {
        const res = await remarcarAula(aula.id, novaDataStr)
        if (res.success) {
          setStatus('remarcada')
          toast.success('Aula remarcada com sucesso!')
          setShowRemarkModal(false)
          router.refresh()
        }
      } else {
        const res = await solicitarRemarcacao(aula.id, novaDataStr)
        if (res.success) {
          setStatus('pendente_remarcacao')
          setDataHoraSolicitada(novaDataStr)
          toast.success('Solicitação de remarcação enviada ao professor!')
          setShowRemarkModal(false)
          router.refresh()
        }
      }
    } catch (error) {
      toast.error(getFriendlyRemarkError(error instanceof Error ? error.message : undefined))
    } finally {
      setLoading(false)
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const result = await uploadHomeworkImage(aula.id, file)
      toast.success(`Anexo enviado com sucesso! +${result.xpAwarded} XP na sua Jornada.`)
      window.location.reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro no upload')
    } finally {
      setUploading(false)
    }
  }

  return (
    <>
      <tr className="hover:bg-slate-50/80 transition-all group border-b border-slate-50">
        <td className="py-6 text-slate-400 text-xs font-black pl-2 text-center w-8">{index}</td>
        <td className="py-6 font-bold text-slate-700 text-sm whitespace-nowrap">
          <div className="flex flex-col">
            <span>{formatDateTime(aula.data_hora)}</span>
            {status === 'pendente_remarcacao' && (
              <span className="text-xs font-black mt-1 uppercase tracking-tighter">
                {dataHoraSolicitada && !formatDateTime(dataHoraSolicitada).includes('Não informada') ? (
                  <span className="text-amber-600">Solicitado p/: {formatDateTime(dataHoraSolicitada)}</span>
                ) : (
                  <span className="text-slate-400 italic font-bold">
                    {isProfessor ? "Aguardando aluno sugerir data" : "Por favor, sugira uma nova data"}
                  </span>
                )}
              </span>
            )}
            {!isProfessor && remarkBlockReason && (
              <div className="mt-1">
                <span className="text-xs font-black uppercase tracking-tighter text-slate-400">
                  Remarcação bloqueada
                </span>
                <p className="text-xs text-slate-500 leading-snug mt-0.5">{remarkBlockReason}</p>
              </div>
            )}
            {status === 'pendente_remarcacao_rejeitada' && (
              <div className="mt-1 flex flex-col">
                <span className="text-xs font-black uppercase tracking-tighter text-red-600">
                  Reserva Rejeitada
                </span>
                {aula.justificativa_professor && (
                  <span className="text-xs font-medium text-slate-500 bg-red-50/50 p-1 rounded-md border border-red-100/30 mt-0.5">
                    &quot;{aula.justificativa_professor}&quot;
                  </span>
                )}
              </div>
            )}
            {aula.motivo_remarcacao && (
              <div className="mt-1 flex flex-col gap-1">
                {(aula.motivo_remarcacao.includes('Conflito') || aula.motivo_remarcacao.includes('Férias') || aula.motivo_remarcacao.includes('Feriado')) && (
                  <Badge className="w-fit bg-emerald-100 text-emerald-700 border-none text-[11px] font-black uppercase px-1.5 py-0">
                    Abonada (S/ Limite)
                  </Badge>
                )}
                <span className={`text-[11px] italic ${
                  (aula.motivo_remarcacao.includes('Recesso') || aula.motivo_remarcacao.includes('Férias') || aula.motivo_remarcacao.includes('Feriado')) 
                    ? 'font-black text-blue-600' 
                    : 'font-medium text-slate-400'
                }`}>
                  {aula.motivo_remarcacao.replace(/\*\*/g, '')}
                </span>
              </div>
            )}
          </div>
        </td>
        <td className="py-6">
          <Badge variant={STATUS_BADGE[status] || 'outline'} className="capitalize text-[11px] font-black uppercase tracking-[0.1em] px-3 py-1 whitespace-nowrap rounded-lg">
            {status === 'dada' ? 'FINALIZADO' : status.replace('_', ' ')}
          </Badge>
        </td>
        <td className="py-6">
          {aula.meet_link ? (
            <a href={aula.meet_link} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-2 text-blue-600 hover:text-blue-800 font-black text-xs uppercase tracking-widest transition-all whitespace-nowrap group/meet">
              <div className="w-7 h-7 rounded-lg bg-blue-50 flex items-center justify-center group-hover/meet:bg-blue-100 transition-colors">
                <Video className="w-3.5 h-3.5" />
              </div>
              Meet
            </a>
          ) : (
            <span className="text-slate-400">—</span>
          )}
        </td>
        <td className="py-6 text-xs text-slate-500 max-w-[300px]">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <div className={`transition-all duration-300 relative ${!isExpanded && aula.homework && aula.homework.length > 80 ? 'max-h-[3.5rem] overflow-hidden' : ''}`}>
                <div className="flex items-start gap-2">
                  <div className="flex-1">
                    {aula.has_homework === false ? (
                      <span className="text-slate-400 font-bold text-[11px] uppercase tracking-tight italic">Nenhuma tarefa para esta aula</span>
                    ) : aula.homework ? (
                      <p className="whitespace-pre-wrap leading-relaxed text-slate-600 font-medium text-[11px]">
                        {aula.homework}
                      </p>
                    ) : new Date(aula.data_hora) > new Date() ? (
                      <span className="text-blue-500/60 font-bold text-xs uppercase tracking-tight italic">Nenhuma lição enviada pelo professor para a próxima aula</span>
                    ) : (
                      <span className="text-slate-300 italic text-[11px]">Aula sem conteúdo registrado</span>
                    )}
                  </div>
                  {aula.homework && (
                    <div className={`shrink-0 mt-0.5 p-1 rounded-md ${aula.homework_completed ? 'bg-green-50 text-green-600' : 'bg-amber-50 text-amber-600'}`}>
                      {aula.homework_completed ? <FileCheck className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                    </div>
                  )}
                </div>
                {!isExpanded && aula.homework && aula.homework.length > 80 && (
                  <div className="absolute bottom-0 left-0 right-0 h-8 bg-gradient-to-t from-white via-white/80 to-transparent pointer-events-none" />
                )}
              </div>
              
              {aula.homework && aula.homework.length > 80 && (
                <button 
                  type="button"
                  onClick={() => setIsExpanded(!isExpanded)}
                  className="text-[11px] font-black uppercase text-blue-500 hover:text-blue-700 flex items-center gap-0.5 transition-colors w-fit tracking-widest"
                >
                  {isExpanded ? (
                    <><ChevronUp className="w-3 h-3" /> Ver Menos</>
                  ) : (
                    <><ChevronDown className="w-3 h-3" /> Ver Tudo</>
                  )}
                </button>
              )}
            </div>
            
            <div className="flex items-center gap-2 flex-wrap">
              {lesson.homework_type && (
                <Badge variant="outline" className={`text-[11px] font-black tracking-widest uppercase rounded-md border-0 ${
                  lesson.homework_type === 'esl_brains' ? 'bg-blue-50 text-blue-600' : 
                  lesson.homework_type === 'evolve' ? 'bg-indigo-50 text-indigo-600' : 
                  'bg-slate-50 text-slate-500'
                }`}>
                  {lesson.homework_type.replace('_', ' ')}
                </Badge>
              )}
              
              {(lesson.ai_summary_pt || lesson.ai_summary_en) && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowAIModal(true)}
                    className="flex items-center gap-1.5 text-[11px] text-amber-600 hover:text-amber-700 font-black uppercase tracking-widest bg-amber-50/50 px-2 py-1 rounded-md transition-all border border-amber-100/50"
                  >
                    <Sparkles className="w-3 h-3" /> Resumo da IA
                  </button>
                  <a
                    href={`/documentos/relatorio-aula/${aula.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 text-[11px] text-slate-500 hover:text-slate-800 font-black uppercase tracking-widest bg-slate-50 px-2 py-1 rounded-md transition-all border border-slate-100"
                    title="Abrir relatório imprimível (PDF)"
                  >
                    <FileText className="w-3 h-3" /> Relatório
                  </a>
                </>
              )}

              {hasLessonDetails && (
                <button
                  type="button"
                  onClick={() => setShowLessonDetailsModal(true)}
                  className="flex items-center gap-1.5 text-[11px] text-blue-600 hover:text-blue-800 font-black uppercase tracking-widest bg-blue-50/60 px-2 py-1 rounded-md transition-all border border-blue-100/60"
                >
                  <NotebookText className="w-3 h-3" /> Ver detalhes
                </button>
              )}

              {lesson.homework_image_url ? (
                <a href={lesson.homework_image_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-[11px] text-blue-600 hover:text-blue-800 font-black uppercase tracking-widest bg-blue-50/50 px-2 py-1 rounded-md transition-all">
                  <Paperclip className="w-3 h-3" /> Ver Anexo
                </a>
              ) : (
                <label className="flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-blue-600 cursor-pointer font-black uppercase tracking-widest transition-all">
                  <Upload className="w-3 h-3" /> 
                  {uploading ? 'Enviando...' : isProfessor ? 'Subir Anexo' : 'Anexar Arquivo'}
                  <input type="file" className="hidden" onChange={handleFileUpload} disabled={uploading} />
                </label>
              )}

              {lesson.homework_type === 'evolve' && lesson.homework_link && (
                <div className="flex items-center gap-2">
                  <a href={lesson.homework_link} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-[11px] text-indigo-600 hover:text-indigo-800 font-black uppercase tracking-widest bg-indigo-50/50 px-2 py-1 rounded-md transition-all">
                    <ExternalLink className="w-3 h-3" /> Cambridge One
                  </a>
                </div>
              )}
            </div>
          </div>
        </td>

        {showContractType && (
          <td className="py-6 px-4 text-[11px] font-black text-slate-400 uppercase tracking-[0.2em] whitespace-nowrap">
            {lesson.contratos 
              ? (lesson.contratos.tipo_contrato === 'ad-hoc' ? 'Personalizado' : 'Semestral')
              : '—'}
          </td>
        )}

        {showStudentName && (
          <td className="py-6 pr-4">
            {studentName && (
              <span className="text-sm font-black text-slate-900 truncate block max-w-[150px]">
                {studentName}
              </span>
            )}
          </td>
        )}

        <td className="py-6 pr-2">
          <div className="flex gap-1 justify-end transition-opacity">
            {isProfessor && (
              <Button size="icon" variant="ghost" className="h-9 w-9 rounded-xl text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-all" onClick={() => setShowManageModal(true)} title="Gerenciar Aula" aria-label="Gerenciar Aula">
                <Settings2 className="w-4 h-4" />
              </Button>
            )}
            {isProfessor && status === 'pendente_remarcacao' && aula.data_hora_solicitada && !formatDateTime(aula.data_hora_solicitada).includes('Não informada') && (
              <Button size="sm" variant="outline" className="h-9 px-4 text-xs font-black uppercase tracking-widest border-amber-200 text-amber-700 hover:bg-amber-50 rounded-xl" onClick={() => {
                const d = new Date(aula.data_hora_solicitada!)
                setSelectedDate(d)
                setSelectedTime(format(d, 'HH:mm'))
                setShowReviewModal(true)
              }}>
                Analisar
              </Button>
            )}
            {canRemark && (status !== 'pendente_remarcacao' || !aula.data_hora_solicitada) && (
              <Button
                size="icon"
                variant="ghost"
                className={`h-9 w-9 rounded-xl transition-all ${remarkBlockReason ? 'text-slate-300 cursor-not-allowed hover:bg-transparent' : 'text-blue-600 hover:bg-blue-50'}`}
                onClick={() => {
                  if (!remarkBlockReason) {
                    setShowRemarkModal(true)
                  }
                }}
                title={remarkBlockReason || 'Remarcar'}
                disabled={Boolean(remarkBlockReason)}
              >
                <RotateCcw className="w-4 h-4" />
              </Button>
            )}
            {canCancel && (
              <Button size="icon" variant="ghost" className="h-9 w-9 rounded-xl text-red-600 hover:text-red-700 hover:bg-red-50 transition-all" onClick={() => setShowCancelModal(true)} title="Cancelar" aria-label="Cancelar">
                <X className="w-4 h-4" />
              </Button>
            )}
          </div>
          {!hasActionButtons ? (
            <span className="block text-right text-lg font-light leading-none text-slate-300">—</span>
          ) : null}
        </td>
      </tr>

      <Dialog open={showRemarkModal} onOpenChange={setShowRemarkModal}>
        <DialogContent className="sm:max-w-[500px] rounded-[2.5rem] border-none shadow-2xl p-0 overflow-hidden bg-white/95 backdrop-blur-xl">
          <div className="bg-blue-600 h-2 w-full" />
          <div className="p-8 space-y-6">
            <DialogHeader>
              <DialogTitle className="text-2xl font-black text-slate-900 tracking-tight leading-none mb-2">Remarcar Aula</DialogTitle>
              <DialogDescription className="text-slate-500 font-medium text-sm">
                {isProfessor 
                  ? "Selecione a nova data e horário para esta aula." 
                  : "Escolha um dia disponível no calendário e o horário desejado."}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-6">
              <div className="bg-slate-50/50 p-4 rounded-3xl border border-slate-100">
                <RescheduleCalendar 
                  selectedDate={selectedDate} 
                  onDateSelect={setSelectedDate} 
                />
              </div>

              <div className="space-y-3">
                <Label htmlFor="aularow-horario" className="text-xs font-black uppercase tracking-[0.2em] text-slate-400 pl-1">Horário Sugerido</Label>
                <Select id="aularow-horario" value={selectedTime} onChange={e => setSelectedTime(e.target.value)} className="h-12 rounded-2xl border-slate-100 bg-white font-bold px-6 outline-none ring-0">
                  {HORARIOS_DISPONIVEIS.map(h => (
                    <option key={h} value={h} className="font-bold text-slate-900">{h}h</option>
                  ))}
                </Select>
              </div>
              
              {!isProfessor && (
                <div className="p-4 rounded-2xl bg-blue-50/50 border border-blue-100/50 text-[11px] leading-snug font-medium text-blue-800">
                   Sua solicitação entrará como <span className="font-bold">pendente</span> até que o professor confirme a disponibilidade.
                </div>
              )}
              {!isProfessor && remarkBlockReason && (
                <div className="p-4 rounded-2xl bg-slate-100 border border-slate-200 text-[11px] leading-snug font-medium text-slate-600">
                  {remarkBlockReason}
                </div>
              )}
            </div>

            <DialogFooter className="flex-col sm:flex-row gap-3">
              <Button variant="ghost" className="h-12 px-6 rounded-2xl font-black text-xs uppercase tracking-widest text-slate-400 hover:bg-slate-50" onClick={() => setShowRemarkModal(false)}>Voltar</Button>
              <Button className="h-12 px-8 rounded-2xl lms-gradient text-white font-black text-xs uppercase tracking-widest shadow-lg shadow-blue-500/20" onClick={handleRemark} disabled={loading || !selectedDate || Boolean(remarkBlockReason)}>
                {loading ? 'Processando...' : isProfessor ? 'Confirmar Remarcação' : 'Enviar Solicitação'}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showCancelModal} onOpenChange={setShowCancelModal}>
        <DialogContent className="sm:max-w-[500px] rounded-[2.5rem] border-none shadow-2xl p-0 overflow-hidden bg-white/95 backdrop-blur-xl">
          <div className="bg-red-600 h-2 w-full" />
          <div className="p-10 space-y-8">
            <DialogHeader>
              <DialogTitle className="text-3xl font-black text-slate-900 tracking-tight leading-none mb-2">Cancelar Aula</DialogTitle>
              <DialogDescription className="text-slate-500 font-medium text-base">
                Tem certeza que deseja cancelar esta aula? Esta ação não poderá ser desfeita.
              </DialogDescription>
            </DialogHeader>

            <div className="p-8 rounded-[2rem] bg-orange-50/50 border border-orange-100/50 text-orange-900 text-sm leading-relaxed relative overflow-hidden group/cancel">
              <div className="absolute top-0 right-0 p-4 opacity-10 group-hover/cancel:rotate-12 transition-transform">
                <AlertCircle className="w-12 h-12" />
              </div>
              <p className="font-black uppercase tracking-widest text-xs text-orange-600 mb-2">Aviso de Política</p>
              <p className="font-medium">
                Cancelamentos com menos de <span className="text-red-600 font-black underline underline-offset-4 Decoration-2">2 horas</span> de antecedência serão contabilizados como aula dada.
              </p>
            </div>

            <DialogFooter className="flex-col sm:flex-row gap-3 pt-4">
              <Button variant="ghost" className="h-14 px-8 rounded-2xl font-black text-xs uppercase tracking-widest text-slate-400 hover:bg-slate-50 transition-all flex-1" onClick={() => setShowCancelModal(false)}>Voltar</Button>
              <Button variant="destructive" className="h-14 px-10 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-red-500/20 hover:scale-[1.02] active:scale-98 transition-all flex-[1.5]" onClick={handleCancel} disabled={loading}>
                {loading ? 'Processando...' : 'Confirmar Cancelamento'}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <ReviewRescheduleModal 
        aula={aula}
        open={showReviewModal}
        onOpenChange={setShowReviewModal}
        onSuggestAlternative={() => {
          setShowReviewModal(false)
          setShowRemarkModal(true)
        }}
      />

      <ManageAulaModal
        aula={aula}
        open={showManageModal}
        onOpenChange={setShowManageModal}
        onSuccess={() => window.location.reload()}
      />

      <Dialog open={showAIModal} onOpenChange={setShowAIModal}>
        <DialogContent className="sm:max-w-[600px] rounded-[2.5rem] border-none shadow-2xl p-0 overflow-hidden bg-white max-h-[90vh] flex flex-col">
          <div className="bg-amber-500 h-2 w-full flex-shrink-0" />
          <div className="p-8 overflow-y-auto flex-1 custom-scrollbar">
            <DialogHeader className="mb-6">
              <div className="flex items-center justify-between">
                <DialogTitle className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  Resumo da Aula (IA)
                </DialogTitle>
                
                <div className="flex bg-slate-100 p-1 rounded-xl shadow-inner border border-slate-200">
                  <button
                    onClick={() => setSummaryLang('pt')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 ${summaryLang === 'pt' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                  >
                    PT
                  </button>
                  <button
                    onClick={() => setSummaryLang('en')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 ${summaryLang === 'en' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                  >
                    EN
                  </button>
                </div>
              </div>
              <DialogDescription className="text-slate-500 font-medium">
                {summaryLang === 'pt' 
                  ? 'Conteúdo sumarizado automaticamente pela inteligência artificial.' 
                  : 'Lesson content automatically summarized by artificial intelligence.'}
              </DialogDescription>
            </DialogHeader>

            <div className="prose prose-slate prose-sm max-w-none prose-headings:font-black prose-headings:tracking-tight prose-headings:text-slate-900 prose-p:text-slate-600 prose-p:leading-relaxed prose-strong:text-slate-900 prose-ul:list-disc prose-ul:pl-4 prose-table:border-collapse prose-th:bg-slate-50 prose-th:text-xs prose-th:font-black prose-th:uppercase prose-th:tracking-widest prose-td:text-xs prose-td:font-medium mb-10">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {(() => {
                  const raw = summaryLang === 'pt' ? lesson.ai_summary_pt : lesson.ai_summary_en
                  // Students don't see corrections / error patterns — teacher-only.
                  return isProfessor ? raw : stripTeacherOnlySections(raw)
                })()}
              </ReactMarkdown>
            </div>

          </div>
          <DialogFooter className="p-6 bg-slate-50 border-t border-slate-100">
            <Button 
              className="w-full h-12 rounded-2xl bg-slate-900 text-white font-black text-xs uppercase tracking-widest"
              onClick={() => setShowAIModal(false)}
            >
              {summaryLang === 'pt' ? 'Fechar Resumo' : 'Close Summary'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showLessonDetailsModal} onOpenChange={setShowLessonDetailsModal}>
        <DialogContent className="sm:max-w-[680px] rounded-[2.5rem] border-none shadow-2xl p-0 overflow-hidden bg-white max-h-[90vh] flex flex-col">
          <div className="bg-blue-600 h-2 w-full flex-shrink-0" />
          <div className="p-8 overflow-y-auto flex-1 space-y-6">
            <DialogHeader>
              <DialogTitle className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
                  <NotebookText className="w-5 h-5" />
                </div>
                Detalhes da Aula
              </DialogTitle>
              <DialogDescription className="text-slate-500 font-medium">
                Conteúdo, homework e anotações registrados para esta aula.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-slate-100 bg-slate-50 px-4 py-4">
                <p className="text-xs font-black uppercase tracking-widest text-slate-400">Data da aula</p>
                <p className="mt-2 text-sm font-bold text-slate-900">{formatDateTime(aula.data_hora)}</p>
              </div>
              <div className="rounded-2xl border border-slate-100 bg-slate-50 px-4 py-4">
                <p className="text-xs font-black uppercase tracking-widest text-slate-400">Prazo do homework</p>
                <p className="mt-2 text-sm font-bold text-slate-900">
                  {lesson.homework_due_date
                    ? formatDateOnly(lesson.homework_due_date)
                    : 'Não informado'}
                </p>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-100 bg-white px-5 py-5">
              <p className="text-xs font-black uppercase tracking-widest text-slate-400">Homework</p>
              <div className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {lesson.homework || 'Nenhum homework registrado para esta aula.'}
              </div>
            </div>

            {visibleClassNotes ? (
              <div className="rounded-3xl border border-slate-100 bg-white px-5 py-5">
                <p className="text-xs font-black uppercase tracking-widest text-slate-400">Anotações da aula</p>
                <div className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                  {visibleClassNotes}
                </div>
              </div>
            ) : null}

            {lesson.vocabulary_json && lesson.vocabulary_json.length > 0 && (
              <div className="space-y-3">
                <p className="text-xs font-black uppercase tracking-widest text-slate-400">Vocabulário</p>
                <div className="grid gap-3 md:grid-cols-2">
                  {lesson.vocabulary_json.map((entry, entryIndex) => (
                    <VocabularyCard
                      key={`${entry.word}-${entryIndex}`}
                      word={entry.word}
                      translation={entry.translation}
                      example={entry.example}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
          <DialogFooter className="p-6 bg-slate-50 border-t border-slate-100">
            <Button
              type="button"
              className="w-full h-12 rounded-2xl bg-slate-900 text-white font-black text-xs uppercase tracking-widest"
              onClick={() => setShowLessonDetailsModal(false)}
            >
              Fechar detalhes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
