'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import ReactMarkdown from '@/components/ui/markdown'
import remarkGfm from 'remark-gfm'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { createClient } from '@/lib/supabase/client'
import { evaluatePlacementEligibility, type PlacementEligibilityResult } from '@/lib/placement-eligibility'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  Layers,
  Loader2,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  Video,
  Volume2,
} from 'lucide-react'
import {
  evaluatePlacementTest,
  generatePlacementQuestions,
  getPlacementAudio,
  gradePlacementModule,
} from '@/lib/actions/placement-test'
import type {
  PlacementEvaluationResult,
  PlacementLevel,
  PlacementModule,
  PlacementModuleSubmission,
  PlacementQuestionSet,
  PlacementSelection,
} from '@/lib/dashboard-types'

import { parsePlacementProgress, placementProgressKey, type PlacementProgress } from '@/lib/placement-progress'

type PlacementStep = 'intro' | 'auto-eval' | 'quiz' | 'result'

const SKILL_LABELS: Record<string, string> = {
  grammar: 'Gramática',
  reading: 'Leitura',
  listening: 'Listening',
}

const LEVEL_OPTIONS: Array<{ level: PlacementLevel; title: string; description: string }> = [
  { level: 'A1', title: 'Iniciante (A1)', description: 'Entendo frases simples e consigo me apresentar.' },
  { level: 'A2', title: 'Básico (A2)', description: 'Consigo lidar com conversas curtas sobre rotina e trabalho.' },
  { level: 'B1', title: 'Pré-intermediário (B1)', description: 'Já consigo me virar em viagens e situações do dia a dia.' },
  { level: 'B2', title: 'Intermediário alto (B2)', description: 'Falo com mais fluidez e entendo textos mais densos.' },
  { level: 'C1', title: 'Avançado (C1)', description: 'Uso o idioma com segurança em contextos acadêmicos e profissionais.' },
]

const MODULE_LABELS: Record<PlacementModule, string> = {
  grammar: 'Grammar & Vocabulary',
  reading: 'Reading Comprehension',
  listening: 'Listening Simulation',
}

const MODULE_SEQUENCE: PlacementModule[] = ['grammar', 'reading', 'listening']
const LEVEL_SEQUENCE: PlacementLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1']

// Rotating messages shown while Gemini writes the questions (can take ~30s).
// Goal: turn the wait into a feature ("made live, just for you") and keep the
// student from clicking away or refreshing mid-generation.
function getGenerationPhrases(level: PlacementLevel): string[] {
  return [
    `A IA está escrevendo questões inéditas no nível ${level}, só para você.`,
    'Nenhum teste é igual ao outro: o seu está nascendo agora, em tempo real.',
    'Calibrando a dificuldade no padrão Cambridge CEFR...',
    'Montando alternativas e protegendo o gabarito com criptografia...',
    'Ajustando o teste à sua autoavaliação para um diagnóstico preciso...',
    'Quase pronto! O teste abre sozinho — não clique em nada.',
  ]
}

const MODULE_TRANSITION_PHRASES = [
  'Analisando seu desempenho no módulo anterior...',
  'A IA está ajustando o nível da próxima etapa para você...',
  'Escrevendo questões novas em tempo real...',
  'Continua automaticamente — não atualize a página.',
]

function getReadableError(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) {
    return error.message
  }
  return fallback
}

export default function LevelTestPage() {
  const [step, setStep] = useState<PlacementStep>('intro')
  const [currentLevel, setCurrentLevel] = useState<PlacementLevel>('A1')
  const [module, setModule] = useState<PlacementModule>('grammar')
  const [questions, setQuestions] = useState<PlacementQuestionSet['questions']>([])
  const [currentModuleData, setCurrentModuleData] = useState<PlacementQuestionSet | null>(null)
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [currentSelections, setCurrentSelections] = useState<PlacementSelection[]>([])
  const [moduleSubmissions, setModuleSubmissions] = useState<PlacementModuleSubmission[]>([])
  const [loading, setLoading] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [result, setResult] = useState<PlacementEvaluationResult | null>(null)
  const [playCount, setPlayCount] = useState(0)
  const [loadingAudio, setLoadingAudio] = useState(false)
  const [isLastConfirmation, setIsLastConfirmation] = useState(false)
  const [showProcessing, setShowProcessing] = useState(false)
  const [audioDuration, setAudioDuration] = useState(0)
  const [audioCurrentTime, setAudioCurrentTime] = useState(0)
  const [cachedAudio, setCachedAudio] = useState<string | null>(null)
  const [eligibility, setEligibility] = useState<PlacementEligibilityResult | null>(null)
  const [eligibilityLoading, setEligibilityLoading] = useState(true)
  const [phraseIndex, setPhraseIndex] = useState(0)
  const [userId, setUserId] = useState<string | null>(null)

  useEffect(() => {
    return () => {
      window.speechSynthesis.cancel()
    }
  }, [])

  // Keeps the test in progress in this browser, so a reload, a closed tab or a
  // dropped connection resumes at the same question instead of losing the answers.
  useEffect(() => {
    if (!userId || step !== 'quiz' || !currentModuleData || questions.length === 0) return
    const progress: PlacementProgress = {
      version: 1,
      savedAt: Date.now(),
      currentLevel,
      module,
      moduleData: currentModuleData,
      questionIndex: currentQuestionIndex,
      selections: currentSelections,
      submissions: moduleSubmissions,
      playCount,
    }
    try {
      window.localStorage.setItem(placementProgressKey(userId), JSON.stringify(progress))
    } catch {
      // Storage full or blocked (private mode): the test still works, just without resume.
    }
  }, [userId, step, currentLevel, module, currentModuleData, questions, currentQuestionIndex, currentSelections, moduleSubmissions, playCount])

  // Progress is saved as the student answers, but still confirm before leaving:
  // the listening audio and the timer of the attempt do not pause.
  useEffect(() => {
    if (step !== 'quiz') return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [step])

  // Rotates the "generating your test" messages while a module loads.
  useEffect(() => {
    if (!loading) {
      setPhraseIndex(0)
      return
    }
    const interval = setInterval(() => setPhraseIndex((value) => value + 1), 4000)
    return () => clearInterval(interval)
  }, [loading])

  useEffect(() => {
    const supabase = createClient()

    async function loadEligibility() {
      setEligibilityLoading(true)
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        setEligibility({
          allowed: false,
          reason: 'blocked',
          title: 'Faça login novamente',
          description: 'Sua sessão precisa estar ativa para iniciar o nivelamento.',
        })
        setEligibilityLoading(false)
        return
      }

      setUserId(user.id)

      const [{ data: profile }, { data: contracts }, { data: latestResult }, { data: invites }] = await Promise.all([
        supabase.from('profiles').select('placement_test_completed').eq('id', user.id).single(),
        supabase.from('contratos').select('status, data_inicio, data_fim').eq('aluno_id', user.id).neq('status', 'cancelado'),
        supabase
          .from('placement_results')
          .select('created_at')
          .eq('student_id', user.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('placement_invites')
          .select('status, valid_from, valid_until')
          .eq('student_id', user.id)
          .eq('status', 'pending'),
      ])

      const nextEligibility = evaluatePlacementEligibility({
          placementTestCompleted: profile?.placement_test_completed,
          latestResultAt: latestResult?.created_at || null,
          contracts: (contracts || []) as Array<{ status?: string | null; data_inicio?: string | null; data_fim?: string | null }>,
          invites: (invites || []) as Array<{ status?: string | null; valid_from?: string | null; valid_until?: string | null }>,
        })
      setEligibility(nextEligibility)

      // Resume a test left halfway, if it is still within the grading window.
      const storageKey = placementProgressKey(user.id)
      let saved: PlacementProgress | null = null
      try {
        saved = parsePlacementProgress(window.localStorage.getItem(storageKey), Date.now())
        if (!saved || !nextEligibility.allowed) window.localStorage.removeItem(storageKey)
      } catch {
        saved = null
      }
      if (saved && nextEligibility.allowed) {
        setCurrentLevel(saved.currentLevel)
        setModule(saved.module)
        setQuestions(saved.moduleData.questions)
        setCurrentModuleData(saved.moduleData)
        setCurrentQuestionIndex(saved.questionIndex)
        setCurrentSelections(saved.selections)
        setModuleSubmissions(saved.submissions)
        setPlayCount(saved.playCount)
        setStep('quiz')
        toast.success('Teste retomado de onde você parou.')
      }

      setEligibilityLoading(false)
    }

    void loadEligibility()
  }, [])

  const currentQuestion = questions[currentQuestionIndex]
  const progress = questions.length > 0 ? ((currentQuestionIndex + 1) / questions.length) * 100 : 0
  const modulePosition = MODULE_SEQUENCE.indexOf(module) + 1

  const introHighlights = useMemo(
    () => [
      {
        title: 'Padrão Cambridge (CEFR)',
        description: 'O teste usa a mesma lógica de progressão de proficiência adotada internacionalmente.',
      },
      {
        title: 'Leitura adaptativa de nível',
        description: 'A dificuldade se ajusta ao seu desempenho para evitar diagnósticos superficiais.',
      },
      {
        title: 'Foco pedagógico prático',
        description: 'O resultado ajuda a calibrar plano, material e ritmo das primeiras aulas.',
      },
    ],
    []
  )

  function clearSavedProgress() {
    if (!userId) return
    try {
      window.localStorage.removeItem(placementProgressKey(userId))
    } catch {
      // nothing to clear
    }
  }

  async function loadModule(
    nextLevel: PlacementLevel,
    nextModule: PlacementModule,
    finishedModule?: PlacementModuleSubmission
  ) {
    setLoading(true)
    try {
      const data = (await generatePlacementQuestions(nextLevel, nextModule)) as PlacementQuestionSet
      if (!data.questions?.length) {
        toast.error(data.error || 'Erro ao gerar questões. Tente novamente.')
        return false
      }

      setCurrentLevel(nextLevel)
      setModule(nextModule)
      setQuestions(data.questions)
      setCurrentModuleData(data)
      setCurrentQuestionIndex(0)
      setCurrentSelections([])
      // Handed in together with the module that follows it. While that one is
      // still being generated the saved progress stays on the finished module,
      // so a reload during the wait resumes there instead of losing the test.
      if (finishedModule) setModuleSubmissions((previous) => [...previous, finishedModule])
      setStep('quiz')
      return true
    } catch (error) {
      toast.error(getReadableError(error, 'Erro ao conectar com a IA.'))
      return false
    } finally {
      setLoading(false)
    }
  }

  async function startQuiz(startLevel?: PlacementLevel) {
    if (eligibilityLoading) return
    if (!eligibility?.allowed) {
      toast.error(eligibility?.description || 'Novo teste ainda não liberado.')
      return
    }
    clearSavedProgress()
    setModuleSubmissions([])
    setCurrentSelections([])
    setResult(null)
    // Show the chosen level on the generation screen before the module arrives.
    if (startLevel) setCurrentLevel(startLevel)
    await loadModule(startLevel || currentLevel, 'grammar')
  }

  function handleAutoEval(level: PlacementLevel) {
    void startQuiz(level)
  }

  function handleAnswer(optionIndex: number) {
    if (!currentQuestion) return

    // One answer per question, by position (the AI may repeat an id): the student
    // answers the last one again after a failed load or after going back to it.
    const newSelections: PlacementSelection[] = [
      ...currentSelections.slice(0, currentQuestionIndex),
      { id: currentQuestion.id, selected: optionIndex },
    ]
    setCurrentSelections(newSelections)

    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex((value) => value + 1)
      return
    }

    if (module === 'listening') {
      setIsLastConfirmation(true)
      return
    }

    void finishModule(newSelections)
  }

  function buildSubmission(selections: PlacementSelection[]): PlacementModuleSubmission {
    return {
      keyToken: currentModuleData?.keyToken || '',
      selections,
      meta: questions.map((q) => ({ id: q.id, question: q.question, options: q.options })),
    }
  }

  async function finishModule(selections: PlacementSelection[]) {
    setLoading(true)
    const submission = buildSubmission(selections)

    // Placar do módulo vem do SERVIDOR (correção via token), não do cliente.
    let ratio = 0
    try {
      const { score, total } = await gradePlacementModule({
        keyToken: submission.keyToken,
        selections,
      })
      ratio = total > 0 ? score / total : 0
    } catch (error) {
      toast.error(getReadableError(error, 'Erro ao corrigir o módulo.'))
    }

    let nextLevel = currentLevel
    const levelIndex = LEVEL_SEQUENCE.indexOf(currentLevel)

    if (ratio > 0.8 && levelIndex < LEVEL_SEQUENCE.length - 1) {
      nextLevel = LEVEL_SEQUENCE[levelIndex + 1]
    } else if (ratio < 0.4 && levelIndex > 0) {
      nextLevel = LEVEL_SEQUENCE[levelIndex - 1]
    }

    const nextModule = module === 'grammar' ? 'reading' : 'listening'
    setPlayCount(0)
    setCachedAudio(null)
    setAudioCurrentTime(0)
    setAudioDuration(0)

    const loaded = await loadModule(nextLevel, nextModule, submission)
    if (!loaded) {
      toast.error('Erro ao carregar o próximo módulo.')
    }
  }

  async function finishTest(selections: PlacementSelection[]) {
    setIsLastConfirmation(false)
    setShowProcessing(true)
    await new Promise((resolve) => setTimeout(resolve, 1800))
    setFinishing(true)
    try {
      const allModules = [...moduleSubmissions, buildSubmission(selections)]
      const evaluation = (await evaluatePlacementTest({
        modules: allModules,
        attemptedLevel: currentLevel,
      })) as PlacementEvaluationResult
      clearSavedProgress()
      setResult(evaluation)
      setStep('result')
    } catch (error) {
      toast.error(getReadableError(error, 'Erro ao salvar resultado.'))
    } finally {
      setFinishing(false)
    }
  }

  async function playAudio() {
    if (playCount >= 2) {
      toast.error('Limite de 2 reproduções atingido.')
      return
    }

    if (!currentModuleData?.text) return

    setLoadingAudio(true)
    try {
      // getPlacementAudio returns a ready-to-play src: a public Storage URL
      // (cached clips) or an inline data URI (caching unavailable).
      let audioSrc = cachedAudio
      if (!audioSrc) {
        audioSrc = await getPlacementAudio(currentModuleData.text, currentModuleData.keyToken || '')
        if (audioSrc) {
          setCachedAudio(audioSrc)
        }
      }

      if (!audioSrc) {
        toast.error('Falha ao gerar o áudio com IA. Tente novamente.')
        return
      }

      setLoadingAudio(false)
      const audio = new Audio(audioSrc)
      audio.onloadedmetadata = () => setAudioDuration(audio.duration)
      audio.ontimeupdate = () => setAudioCurrentTime(audio.currentTime)
      audio.onended = () => {
        setPlayCount((value) => value + 1)
        setAudioCurrentTime(0)
      }
      void audio.play()
    } catch (error) {
      toast.error(getReadableError(error, 'Erro ao processar o áudio.'))
    } finally {
      setLoadingAudio(false)
    }
  }

  function restartFlow() {
    clearSavedProgress()
    setStep('intro')
    setCurrentLevel('A1')
    setModule('grammar')
    setQuestions([])
    setCurrentModuleData(null)
    setCurrentQuestionIndex(0)
    setCurrentSelections([])
    setModuleSubmissions([])
    setLoading(false)
    setFinishing(false)
    setResult(null)
    setPlayCount(0)
    setLoadingAudio(false)
    setIsLastConfirmation(false)
    setShowProcessing(false)
    setAudioDuration(0)
    setAudioCurrentTime(0)
    setCachedAudio(null)
  }

  if (showProcessing && !result) {
    return (
      <div className="max-w-xl mx-auto py-24 px-4 text-center space-y-12 animate-in fade-in zoom-in-95 duration-700">
        <div className="relative w-32 h-32 mx-auto">
          <div className="absolute inset-0 bg-indigo-600/20 rounded-[2.5rem] animate-ping" />
          <div className="relative bg-indigo-600 w-32 h-32 rounded-[2.5rem] flex items-center justify-center shadow-2xl shadow-indigo-500/40">
            <BrainCircuit className="w-14 h-14 text-white animate-pulse" />
          </div>
        </div>

        <div className="space-y-6">
          <div className="inline-flex items-center gap-2 bg-indigo-50 text-indigo-600 px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-widest border border-indigo-100">
            <Loader2 className="w-3 h-3 animate-spin" /> Analisando seu desempenho
          </div>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight">Processando seu mapeamento</h1>
          <p className="text-slate-500 font-medium text-sm leading-relaxed max-w-sm mx-auto">
            Estamos cruzando suas respostas com os parâmetros Cambridge para chegar ao diagnóstico final.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-4">
          {['Grammar', 'Reading', 'Listening'].map((skill) => (
            <div
              key={skill}
              className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm animate-in slide-in-from-bottom-2 duration-700"
            >
              <div className="h-1 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-indigo-600 transition-all duration-1000" style={{ width: '100%' }} />
              </div>
              <p className="text-[11px] font-black text-slate-400 uppercase mt-2">{skill}</p>
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (isLastConfirmation) {
    return (
      <div className="max-w-2xl mx-auto py-24 px-4 text-center space-y-10 animate-in fade-in slide-in-from-bottom-8 duration-700">
        <div className="w-20 h-20 rounded-[2rem] bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto shadow-sm">
          <CheckCircle2 className="w-10 h-10" />
        </div>

        <div className="space-y-4">
          <h2 className="text-xs font-black text-emerald-600 uppercase tracking-[0.3em]">Etapas concluídas</h2>
          <h1 className="text-5xl font-black text-slate-900 tracking-tight leading-tight">Excelente trabalho</h1>
          <p className="text-slate-500 font-medium text-lg max-w-md mx-auto">
            Você completou todos os módulos. Agora vamos gerar seu diagnóstico técnico final.
          </p>
        </div>

        <div className="pt-8 space-y-4">
          <Button
            onClick={() => void finishTest(currentSelections)}
            className="w-full h-20 rounded-[2.5rem] lms-gradient text-white font-black text-sm uppercase tracking-[0.3em] shadow-2xl shadow-blue-500/30 hover:scale-[1.02] active:scale-95 transition-all group overflow-hidden"
          >
            <div className="relative z-10 flex items-center justify-center gap-4">
              <span>Gerar meu resultado</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </div>
          </Button>
          <Button
            variant="ghost"
            className="w-full h-12 rounded-2xl font-black text-xs uppercase tracking-widest text-slate-400"
            onClick={() => setIsLastConfirmation(false)}
          >
            Voltar ao último módulo
          </Button>
        </div>
      </div>
    )
  }

  if (step === 'intro') {
    return (
      <div className="max-w-3xl mx-auto py-12 px-4 space-y-12 animate-in fade-in slide-in-from-bottom-4 duration-700">
        <div className="text-center space-y-6">
          <div className="inline-flex items-center gap-2 bg-indigo-50 text-indigo-600 px-6 py-2.5 rounded-full text-xs font-black uppercase tracking-widest border border-indigo-100 mb-2">
            <Sparkles className="w-4 h-4 text-indigo-500 animate-pulse" /> IA + Cambridge CEFR
          </div>
          <h1 className="text-5xl font-black text-slate-900 tracking-tight leading-[1.1]">
            Mapeamento de <span className="text-indigo-600">proficiência</span>
          </h1>
          <p className="text-slate-500 font-medium text-lg leading-relaxed max-w-xl mx-auto">
            Uma avaliação técnica e adaptativa para identificar seu ponto exato de partida em inglês.
          </p>
        </div>

        <div className={`rounded-[2rem] border px-6 py-5 ${eligibility?.allowed ? 'border-emerald-100 bg-emerald-50/70' : 'border-amber-100 bg-amber-50/70'}`}>
          <p className="text-xs font-black uppercase tracking-widest text-slate-400">Liberação do teste</p>
          <p className="mt-2 text-xl font-black tracking-tight text-slate-900">
            {eligibilityLoading ? 'Verificando regras do portal...' : eligibility?.title}
          </p>
          <p className="mt-2 text-sm font-medium leading-relaxed text-slate-500">
            {eligibilityLoading
              ? 'Estamos validando se este é um momento adequado para um novo nivelamento.'
              : eligibility?.description}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 h-full">
          <Card className="glass-card border-none shadow-2xl rounded-[3rem] overflow-hidden p-10 flex flex-col justify-between">
            <div className="space-y-8">
              <div className="space-y-2">
                <h3 className="text-xs font-black text-indigo-600 uppercase tracking-widest">Como funciona</h3>
                <h2 className="text-2xl font-black text-slate-900 leading-tight">
                  Um fluxo rápido, adaptativo e mais útil para o seu plano.
                </h2>
              </div>

              <div className="space-y-6">
                {introHighlights.map((item) => (
                  <div key={item.title} className="flex gap-4">
                    <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center shrink-0 mt-0.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600" />
                    </div>
                    <div>
                      <p className="text-xs font-black text-slate-900 uppercase tracking-tight">{item.title}</p>
                      <p className="text-[11px] text-slate-500 font-medium leading-relaxed">{item.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <Button
              onClick={() => setStep('auto-eval')}
              disabled={eligibilityLoading || !eligibility?.allowed}
              className="mt-12 w-full h-16 rounded-2xl lms-gradient text-white font-black text-xs uppercase tracking-widest shadow-xl shadow-blue-500/20 hover:scale-[1.02] active:scale-98 transition-all flex items-center justify-center gap-3 disabled:opacity-50 disabled:grayscale disabled:hover:scale-100"
            >
              <ArrowRight className="w-5 h-5" />
              {eligibilityLoading ? 'Validando acesso' : eligibility?.allowed ? 'Escolher nível inicial' : 'Aguardando liberação'}
            </Button>
          </Card>

          <div className="space-y-6">
            <div className="bg-white p-8 rounded-[2.5rem] shadow-xl border border-slate-50 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-slate-50 text-indigo-600 flex items-center justify-center shadow-sm">
                <Target className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-black text-slate-900 uppercase tracking-tight">Diagnóstico mais preciso</p>
                <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
                  A dificuldade muda com base nas suas respostas para evitar um resultado superficial.
                </p>
              </div>
            </div>

            <div className="bg-slate-900 p-8 rounded-[2.5rem] shadow-xl space-y-4 text-white">
              <div className="w-12 h-12 rounded-2xl bg-white/10 text-indigo-300 flex items-center justify-center shadow-inner">
                <Layers className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-black text-white uppercase tracking-tight">3 módulos</p>
                <p className="text-[11px] text-white/60 font-medium leading-relaxed">
                  Gramática, leitura e listening para medir compreensão, estrutura e repertório.
                </p>
              </div>
            </div>

            <div className="bg-indigo-600 p-8 rounded-[2.5rem] shadow-xl space-y-4 text-white">
              <div className="w-12 h-12 rounded-2xl bg-white/10 text-white flex items-center justify-center shadow-inner">
                <BrainCircuit className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-black text-white uppercase tracking-tight">Resultado aplicável</p>
                <p className="text-[11px] text-white/70 font-medium leading-relaxed">
                  O diagnóstico alimenta o material, o ritmo de aula e os próximos objetivos pedagógicos.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Full-screen "your test is being written live" experience: the first Gemini
  // generation can take ~30s and the only feedback used to be a button spinner.
  if (step === 'auto-eval' && loading) {
    const phrases = getGenerationPhrases(currentLevel)
    return (
      <div className="max-w-xl mx-auto py-24 px-4 text-center space-y-12 animate-in fade-in zoom-in-95 duration-700">
        <div className="relative w-32 h-32 mx-auto">
          <div className="absolute inset-0 bg-indigo-600/20 rounded-[2.5rem] animate-ping" />
          <div className="relative bg-indigo-600 w-32 h-32 rounded-[2.5rem] flex items-center justify-center shadow-2xl shadow-indigo-500/40">
            <Sparkles className="w-14 h-14 text-white animate-pulse" />
          </div>
        </div>

        <div className="space-y-6">
          <div className="inline-flex items-center gap-2 bg-indigo-50 text-indigo-600 px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-widest border border-indigo-100">
            <Loader2 className="w-3 h-3 animate-spin" /> Gerando seu teste com IA
          </div>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight">
            Sua prova está sendo criada <span className="text-indigo-600">agora</span>
          </h1>
          <p
            key={phraseIndex}
            className="text-slate-500 font-medium text-sm leading-relaxed max-w-sm mx-auto min-h-[40px] animate-in fade-in slide-in-from-bottom-2 duration-500"
          >
            {phrases[phraseIndex % phrases.length]}
          </p>
        </div>

        <div className="space-y-4">
          <div className="h-1.5 w-full max-w-xs mx-auto bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full w-1/3 bg-indigo-600 rounded-full animate-[loading-slide_1.5s_ease-in-out_infinite]" />
          </div>
          <style>{`@keyframes loading-slide { 0% { margin-left: -35%; } 100% { margin-left: 100%; } }`}</style>
          <div className="inline-flex items-center gap-2 bg-amber-50 text-amber-700 px-5 py-2.5 rounded-2xl text-xs font-bold border border-amber-100">
            Aguarde nesta tela — o teste começa sozinho. Não clique em voltar nem atualize a página.
          </div>
        </div>
      </div>
    )
  }

  if (step === 'auto-eval') {
    return (
      <div className="max-w-2xl mx-auto py-12 px-4 text-center space-y-12 animate-in fade-in zoom-in-95 duration-700">
        <div className="space-y-4">
          <h2 className="text-xs font-black text-indigo-600 uppercase tracking-[0.3em]">Etapa 1 de 2</h2>
          <h1 className="text-4xl font-black text-slate-900 tracking-tight leading-tight">
            Como você avalia seu inglês hoje?
          </h1>
          <p className="text-slate-500 font-medium text-sm">
            Isso nos ajuda a definir um ponto de partida mais coerente para o teste.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4">
          {LEVEL_OPTIONS.map((item) => (
            <button
              key={item.level}
              onClick={() => handleAutoEval(item.level)}
              disabled={loading}
              className="p-8 rounded-[2.5rem] bg-white border-2 border-slate-100 hover:border-indigo-600 hover:shadow-2xl hover:shadow-indigo-500/10 transition-all text-left group flex items-center justify-between gap-6"
            >
              <div className="space-y-1">
                <p className="text-lg font-black text-slate-900 group-hover:text-indigo-600 transition-colors uppercase tracking-tight">
                  {item.title}
                </p>
                <p className="text-xs text-slate-500 font-medium leading-tight">{item.description}</p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-slate-50 group-hover:bg-indigo-600 group-hover:text-white flex items-center justify-center transition-all">
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <ArrowRight className="w-5 h-5" />}
              </div>
            </button>
          ))}
        </div>

        <Button
          variant="ghost"
          className="text-xs font-black uppercase tracking-widest text-slate-400"
          onClick={() => setStep('intro')}
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Voltar
        </Button>
      </div>
    )
  }

  if (step === 'quiz') {
    if (!currentQuestion) {
      return (
        <div className="flex flex-col items-center justify-center py-24 gap-4">
          <Loader2 className="w-12 h-12 text-indigo-600 animate-spin" />
          <p className="text-slate-500 font-medium">Preparando seu próximo desafio...</p>
        </div>
      )
    }

    return (
      <div className="max-w-4xl mx-auto py-12 px-4 space-y-8">
        <div className="space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-2 text-xs font-black uppercase tracking-widest">
              <span className="rounded-full bg-indigo-50 px-3 py-1 text-indigo-600">
                Módulo {modulePosition} de 3
              </span>
              <span className="rounded-full bg-slate-50 px-3 py-1 text-slate-500">
                {MODULE_LABELS[module]}
              </span>
              <span className="rounded-full bg-slate-50 px-3 py-1 text-slate-500">Nível {currentLevel}</span>
            </div>
            <span className="text-xs font-black uppercase tracking-widest text-slate-400">
              Questão {currentQuestionIndex + 1} de {questions.length}
            </span>
          </div>
          <Progress value={progress} className="h-2 rounded-full bg-slate-100" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {currentModuleData?.text ? (
            <div className="lg:col-span-5 animate-in slide-in-from-left-4 duration-500">
              <h3 className="text-xs font-black text-indigo-600 uppercase tracking-[0.2em] mb-4 flex items-center gap-2">
                {module === 'reading' ? <BookOpen className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
                {module === 'reading' ? 'Contexto de leitura' : 'Áudio da questão'}
              </h3>

              {module === 'reading' ? (
                <div className="p-8 rounded-[3.5rem] bg-indigo-50/50 border border-indigo-100/50 text-slate-700 font-medium leading-relaxed text-sm italic shadow-inner">
                  &quot;{currentModuleData.text}&quot;
                </div>
              ) : (
                <div className="p-12 rounded-[3.5rem] bg-slate-900 text-white flex flex-col items-center justify-center gap-6 text-center border-none shadow-2xl relative overflow-hidden group">
                  <div className="absolute inset-0 bg-indigo-600/10 group-hover:bg-indigo-600/20 transition-colors" />
                  <div className="relative z-10 space-y-5">
                    <button
                      onClick={() => void playAudio()}
                      disabled={playCount >= 2 || loadingAudio || audioCurrentTime > 0}
                      className={`mx-auto w-32 h-32 rounded-full flex flex-col items-center justify-center gap-1 transition-all ${
                        playCount >= 2
                          ? 'bg-slate-800 text-slate-600 cursor-not-allowed'
                          : 'bg-indigo-600 text-white hover:scale-105 active:scale-95 shadow-2xl shadow-indigo-500/40'
                      }`}
                    >
                      {loadingAudio ? (
                        <Loader2 className="w-10 h-10 animate-spin" />
                      ) : audioCurrentTime > 0 ? (
                        <>
                          <Volume2 className="w-8 h-8 animate-pulse" />
                          <span className="text-xs mt-1 font-mono font-bold">
                            {Math.floor(audioCurrentTime)}/{Math.floor(audioDuration || 0)}s
                          </span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-10 h-10" />
                          <span className="text-xs mt-1 font-black uppercase tracking-widest">
                            {playCount}/2
                          </span>
                        </>
                      )}
                    </button>
                    <div className="space-y-2">
                      <p className="text-xs font-black uppercase tracking-widest text-indigo-400">
                        {loadingAudio
                          ? 'Gerando áudio com IA...'
                          : audioCurrentTime > 0
                            ? 'Reproduzindo áudio...'
                            : playCount >= 2
                              ? 'Limite atingido'
                              : 'Ouvir áudio da questão'}
                      </p>
                      <p className="text-[11px] text-slate-400 font-medium max-w-[220px] mx-auto leading-relaxed">
                        {loadingAudio
                          ? 'A geração do áudio pode levar alguns segundos.'
                          : audioCurrentTime > 0
                            ? 'Escute com atenção antes de responder.'
                            : 'Você pode reproduzir este áudio até duas vezes.'}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : null}

          <Card
            className={`${currentModuleData?.text ? 'lg:col-span-7' : 'lg:col-span-12'} glass-card border-none shadow-2xl rounded-[3rem] overflow-hidden p-12 relative`}
          >
            {loading ? (
              <div className="absolute inset-0 bg-white/90 backdrop-blur-sm z-50 flex flex-col items-center justify-center text-center p-8 animate-in fade-in duration-300">
                <Loader2 className="w-12 h-12 text-indigo-600 animate-spin mb-4" />
                <h3 className="text-lg font-black text-slate-900 tracking-tight">Gerando a próxima etapa...</h3>
                <p
                  key={phraseIndex}
                  className="text-sm text-slate-500 font-medium min-h-[40px] animate-in fade-in slide-in-from-bottom-2 duration-500"
                >
                  {MODULE_TRANSITION_PHRASES[phraseIndex % MODULE_TRANSITION_PHRASES.length]}
                </p>
              </div>
            ) : null}

            <div className="space-y-12">
              <h2 lang="en" className="text-2xl font-black text-slate-900 leading-tight">{currentQuestion.question}</h2>

              <div className="grid grid-cols-1 gap-4">
                {currentQuestion.options.map((option, index) => (
                  <button
                    key={`${currentQuestion.id}-${index}`}
                    disabled={loading}
                    onClick={() => handleAnswer(index)}
                    className="group relative flex items-center p-6 rounded-3xl border-2 border-slate-100 hover:border-indigo-500 hover:bg-indigo-50/50 transition-all text-left"
                  >
                    <div className="w-10 h-10 rounded-2xl bg-slate-100 group-hover:bg-indigo-600 group-hover:text-white transition-all flex items-center justify-center text-xs font-black mr-6">
                      {String.fromCharCode(65 + index)}
                    </div>
                    <span lang="en" className="text-base font-bold text-slate-600 group-hover:text-slate-900">
                      {option}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </Card>
        </div>
      </div>
    )
  }

  if (step === 'result') {
    return (
      <div className="max-w-2xl mx-auto py-12 px-4 text-center space-y-12 animate-in fade-in slide-in-from-bottom-4 duration-700">
        <div className="w-24 h-24 rounded-[2.5rem] bg-indigo-600 text-white flex items-center justify-center mx-auto shadow-2xl shadow-indigo-500/30">
          {finishing ? <Loader2 className="w-10 h-10 animate-spin" /> : <Trophy className="w-10 h-10" />}
        </div>

        <div className="space-y-4">
          <h1 className="text-4xl font-black text-slate-900 leading-tight">Mapeamento concluído</h1>
          <p className="text-slate-500 text-lg font-medium">
            Processamos {result?.total ?? 0} respostas com base nos critérios Cambridge/CEFR.
          </p>
        </div>

        <div className="bg-white p-12 rounded-[3.5rem] shadow-2xl border-indigo-50 border relative overflow-hidden">
          <div className="relative z-10 space-y-6">
            <div className="space-y-1">
              <p className="text-xs font-black uppercase tracking-widest text-indigo-400">
                Nível sugerido
              </p>
              <div className="text-8xl font-black text-indigo-600 tracking-tighter">
                {result?.suggestedLevel || '...'}
              </div>
              <p className="text-sm font-bold text-slate-400 uppercase tracking-tight">
                {result?.suggestedNivel || 'Processando'}
              </p>
              {result?.promoted && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-black uppercase tracking-widest text-emerald-600">
                  <ArrowRight className="h-3 w-3 -rotate-45" />
                  Promovido de {result.attemptedLevel}
                </span>
              )}
            </div>

            {result?.skillBreakdown && result.skillBreakdown.length > 0 && (
              <div className="space-y-3 rounded-3xl border border-slate-100 bg-white p-6 text-left">
                <p className="text-xs font-black uppercase tracking-widest text-slate-400">Desempenho por habilidade</p>
                {result.skillBreakdown.map((skill) => (
                  <div key={skill.module} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                      <span>{SKILL_LABELS[skill.module] || skill.module}</span>
                      <span className="text-slate-400">
                        {skill.score}/{skill.total} · {skill.estimatedLevel}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-indigo-500 transition-all"
                        style={{ width: `${Math.round(skill.ratio * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100 text-left space-y-4">
              <div className="flex items-center gap-3 text-indigo-600">
                <Sparkles className="w-4 h-4" />
                <p className="text-xs font-black uppercase tracking-widest">Validação técnica</p>
              </div>
              {result?.insights ? (
                <div className="prose prose-sm max-w-none text-xs leading-relaxed text-slate-600 [&_strong]:text-slate-800 [&_ul]:my-1 [&_ul]:pl-4 [&_li]:list-disc">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{result.insights}</ReactMarkdown>
                </div>
              ) : (
                <p className="text-xs text-slate-500 font-medium leading-relaxed">
                  Diagnóstico concluído para o nível {result?.suggestedLevel}. Sua jornada foi calibrada com sucesso.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 pt-8 border-t border-slate-100 mt-8">
              <Link
                href="/aluno"
                className="flex w-full h-16 rounded-2xl lms-gradient text-white font-black text-xs uppercase tracking-widest shadow-xl shadow-blue-500/20 items-center justify-center gap-3 transition-all hover:scale-[1.02] active:scale-95 no-underline"
              >
                <span className="translate-y-[1px]">Acessar meu painel</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Button
                variant="ghost"
                className="h-12 rounded-2xl font-black text-xs uppercase tracking-widest text-slate-400"
                onClick={restartFlow}
              >
                <RotateCcw className="w-4 h-4 mr-2" />
                Refazer nivelamento
              </Button>
            </div>
          </div>
          <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-50 rounded-full -mr-16 -mt-16 opacity-50" />
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-blue-50 rounded-full -ml-24 -mb-24 opacity-50" />
        </div>
      </div>
    )
  }

  return null
}
