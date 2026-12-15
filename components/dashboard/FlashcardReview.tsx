'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { RotateCcw, Volume2 } from 'lucide-react'
import { updateFlashcardReview } from '@/lib/actions/flashcards'
import { getAIVocabularyAudio } from '@/lib/actions/audio'
import { buildCloze, pickCardMode } from '@/lib/flashcards-cloze'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'

interface Flashcard {
  id: string
  word: string
  translation: string
  example?: string
}

// SM-2 quality scale (0–5). We expose four honest outcomes instead of a
// 1–5 row where the two lowest buttons behaved identically.
const REVIEW_OPTIONS = [
  { quality: 1, label: 'Errei', hint: 'Não lembrei', className: 'text-rose-700' },
  { quality: 3, label: 'Difícil', hint: 'Lembrei com esforço', className: 'text-amber-700' },
  { quality: 4, label: 'Bom', hint: 'Lembrei', className: 'text-blue-700' },
  { quality: 5, label: 'Fácil', hint: 'Dominado', className: 'text-emerald-700' },
] as const

export default function FlashcardReview({ cards }: { cards: Flashcard[] }) {
  const router = useRouter()
  const [currentIdx, setCurrentIdx] = useState(0)
  const [isFlipped, setIsFlipped] = useState(false)
  const [completed, setCompleted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [audioLoading, setAudioLoading] = useState(false)
  const [xpFlash, setXpFlash] = useState<{ amount: number; key: number } | null>(null)
  // Synchronous guard: `disabled={loading}` only takes effect after a re-render,
  // so rapid double-clicks can fire two reviews before the buttons disable,
  // overshooting the card index. This blocks the second call immediately.
  const submittingRef = useRef(false)

  // `currentIdx >= cards.length` guards against any out-of-range state so a stray
  // index can never render an undefined card (which would crash the page).
  if (cards.length === 0 || completed || currentIdx >= cards.length) {
    return (
      <div className="flex flex-col items-center space-y-5 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
        <div className="space-y-2">
          <h3 className="text-base font-semibold text-slate-900">Tudo revisado</h3>
          <p className="text-sm text-slate-500">
            Você terminou as palavras de hoje.
          </p>
        </div>
        <Button
          onClick={() => router.refresh()}
          variant="outline"
        >
          Revisar de novo
        </Button>
      </div>
    )
  }

  const currentCard = cards[currentIdx]
  // Study-mode variety: rotate between showing the word, a "complete the
  // sentence" cloze (when the example contains the word), and an audio prompt.
  const cloze = buildCloze(currentCard.example, currentCard.word)
  const cardMode = pickCardMode(currentIdx, Boolean(cloze))

  const handleReview = async (quality: number) => {
    if (submittingRef.current) return
    submittingRef.current = true
    setLoading(true)
    try {
      const result = await updateFlashcardReview(currentCard.id, quality)
      setXpFlash({ amount: result.xpAwarded, key: currentIdx + 1 })
      toast.success(`Revisão salva. +${result.xpAwarded} XP na sua Jornada.`, {
        id: 'journey-xp',
        duration: 1800,
      })

      if (currentIdx < cards.length - 1) {
        setIsFlipped(false)
        setCurrentIdx((prev) => prev + 1)
      } else {
        setCompleted(true)
      }
    } catch {
      toast.error('Erro ao salvar revisão')
    } finally {
      setLoading(false)
      submittingRef.current = false
    }
  }

  const speak = async (text: string) => {
    setAudioLoading(true)
    try {
      const res = await getAIVocabularyAudio(text)
      if (res.success && res.audio) {
        const audio = new Audio(`data:audio/wav;base64,${res.audio}`)
        await audio.play()
      } else {
        throw new Error('AI TTS failed')
      }
    } catch (err) {
      console.warn('Falling back to browser TTS:', err)
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = 'en-US'
      window.speechSynthesis.speak(utterance)
    } finally {
      setAudioLoading(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm text-slate-600">
            {currentIdx + 1} de {cards.length}
          </span>
        </div>
        <div className="h-1.5 w-32 overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full bg-blue-500 transition-all"
            style={{ width: `${((currentIdx + 1) / cards.length) * 100}%` }}
          />
        </div>
      </div>

      <div
        role="button"
        tabIndex={0}
        aria-label={isFlipped ? 'Carta virada, mostrando tradução' : 'Clique ou pressione Enter para virar a carta'}
        className="relative h-80 w-full cursor-pointer perspective-1000 group rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
        onClick={() => !isFlipped && setIsFlipped(true)}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isFlipped) {
            e.preventDefault()
            setIsFlipped(true)
          }
        }}
      >
        {xpFlash ? (
          <div
            key={xpFlash.key}
            className="animate-xp pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-full bg-emerald-700 px-4 py-1.5 text-sm font-semibold text-white"
          >
            +{xpFlash.amount} XP
          </div>
        ) : null}
        <div className={`relative h-full w-full preserve-3d transition-all ${isFlipped ? 'rotate-y-180' : ''}`}>
          <div className="absolute inset-0 backface-hidden">
            <Card className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden border-none p-10 text-center glass-card">
              <Badge className="absolute top-6 left-6 border-none bg-slate-100 text-xs font-medium text-slate-400">
                {cardMode === 'cloze' ? 'Complete' : cardMode === 'audio' ? 'Ouça' : 'Inglês'}
              </Badge>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  void speak(currentCard.word)
                }}
                disabled={audioLoading}
                className="absolute top-6 right-6 flex h-10 w-10 items-center justify-center rounded-lg border border-slate-100 bg-slate-50 text-slate-400 transition-all hover:bg-blue-50 hover:text-blue-600 disabled:opacity-50"
              >
                {audioLoading ? <Loader2 className="h-4 w-4 animate-spin text-blue-500" /> : <Volume2 className="h-4 w-4" />}
              </button>
              {cardMode === 'cloze' ? (
                <div className="space-y-3 px-2">
                  <p className="text-xs font-medium text-blue-600">Complete a frase</p>
                  <p className="text-2xl font-medium leading-snug text-slate-900">{cloze}</p>
                </div>
              ) : cardMode === 'audio' ? (
                <div className="flex flex-col items-center gap-3">
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      void speak(currentCard.word)
                    }}
                    disabled={audioLoading}
                    aria-label="Ouvir a palavra"
                    className="flex h-20 w-20 items-center justify-center rounded-full bg-blue-600 text-white transition-transform disabled:opacity-50"
                  >
                    {audioLoading ? <Loader2 className="h-8 w-8 animate-spin" /> : <Volume2 className="h-8 w-8" />}
                  </button>
                  <p className="text-xs font-medium text-slate-400">Ouça e recorde a palavra</p>
                </div>
              ) : (
                <p lang="en" className="text-2xl font-semibold leading-tight tracking-tight text-slate-900">{currentCard.word}</p>
              )}
              <div className="mt-8 flex items-center justify-center gap-2 text-blue-600 transition-colors group-hover:text-blue-600">
                <RotateCcw className="h-4 w-4" />
                <span className="text-xs font-medium">Ver tradução</span>
              </div>
            </Card>
          </div>

          <div className="absolute inset-0 backface-hidden rotate-y-180">
            <Card className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden p-10 text-center">
              <Badge className="absolute top-6 left-6 border-none bg-slate-100 text-xs font-medium text-slate-600">
                Português
              </Badge>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  void speak(currentCard.word)
                }}
                disabled={audioLoading}
                className="absolute top-6 right-6 flex h-10 w-10 items-center justify-center rounded-lg border border-blue-100 bg-white text-blue-600 transition-all hover:bg-white hover:text-blue-600 disabled:opacity-50"
              >
                {audioLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <div className="space-y-6">
                <div>
                  <p className="mb-1 text-xs font-medium text-blue-600">Tradução</p>
                  <p className="text-2xl font-semibold tracking-tight text-slate-900">{currentCard.translation}</p>
                </div>
                {currentCard.example && (
                  <div>
                    <p className="mb-1 text-xs font-medium text-slate-400 italic">Exemplo</p>
                    <p lang="en" className="text-sm font-semibold italic text-slate-600">&quot;{currentCard.example}&quot;</p>
                  </div>
                )}
              </div>
            </Card>
          </div>
        </div>
      </div>

      <div className={`transition-colors ${isFlipped ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-4 opacity-0'}`}>
        <p className="mb-6 text-center text-sm text-slate-600">
          Como foi lembrar desta palavra?
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {REVIEW_OPTIONS.map((opt) => (
            <button
              key={opt.quality}
              onClick={() => void handleReview(opt.quality)}
              disabled={loading}
              aria-label={`${opt.label} — ${opt.hint}`}
              title={opt.hint}
              className={`
                flex h-16 flex-col items-center justify-center gap-0.5 rounded-lg border border-slate-300 bg-white transition-colors hover:bg-slate-50 
                ${opt.className}
                ${loading ? 'opacity-50 grayscale' : ''}
              `}
            >
              <span className="text-sm font-medium">{opt.label}</span>
              <span className="text-xs text-slate-600">{opt.hint}</span>
            </button>
          ))}
        </div>
      </div>

      <style jsx global>{`
        .perspective-1000 { perspective: 1000px; }
        .preserve-3d { transform-style: preserve-3d; }
        .backface-hidden { backface-visibility: hidden; }
        .rotate-y-180 { transform: rotateY(180deg); }
        @keyframes xpFloat {
          0% { opacity: 0; transform: translate(-50%, 10px) scale(0.85); }
          20% { opacity: 1; transform: translate(-50%, 0) scale(1); }
          75% { opacity: 1; }
          100% { opacity: 0; transform: translate(-50%, -16px) scale(1); }
        }
        .animate-xp { animation: xpFloat 1.4s ease-out forwards; }
      `}</style>
    </div>
  )
}
