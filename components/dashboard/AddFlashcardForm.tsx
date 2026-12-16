'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Languages, Plus } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { addFlashcard } from '@/lib/actions/flashcards'

export default function AddFlashcardForm() {
  const [loading, setLoading] = useState(false)
  const [word, setWord] = useState('')
  const [translation, setTranslation] = useState('')
  const [example, setExample] = useState('')

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)

    try {
      const result = await addFlashcard(word, translation, example)
      toast.success(`Palavra salva no banco! +${result.xpAwarded} XP na sua Jornada.`, {
        id: 'journey-xp',
      })
      setWord('')
      setTranslation('')
      setExample('')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao salvar flashcard.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-2">
        <label htmlFor="flashcard-word" className="ml-1 text-xs font-medium text-slate-400">
          Palavra ou Expressão
        </label>
        <div className="relative">
          <Input
            id="flashcard-word"
            name="word"
            required
            value={word}
            onChange={(event) => setWord(event.target.value)}
            placeholder="Ex: Overwhelmed"
            className="h-12 rounded-lg border-none bg-slate-50 pl-10 font-medium placeholder:text-slate-300 focus:ring-2 focus:ring-blue-500/20"
          />
          <Languages className="absolute top-4 left-3.5 h-4 w-4 text-slate-400" />
        </div>
      </div>

      <div className="space-y-2">
        <label htmlFor="flashcard-translation" className="ml-1 text-xs font-medium text-slate-400">
          Tradução
        </label>
        <div className="relative">
          <Input
            id="flashcard-translation"
            name="translation"
            required
            value={translation}
            onChange={(event) => setTranslation(event.target.value)}
            placeholder="Ex: Sobrecarregado"
            className="h-12 rounded-lg border-none bg-slate-50 pl-10 font-medium placeholder:text-slate-300 focus:ring-2 focus:ring-blue-500/20"
          />
          <Languages className="absolute top-4 left-3.5 h-4 w-4 text-slate-400" />
        </div>
      </div>

      <div className="space-y-2">
        <label htmlFor="flashcard-example" className="ml-1 text-xs font-medium text-slate-400">
          Exemplo de Uso (Opcional)
        </label>
        <Input
          id="flashcard-example"
            name="example"
          value={example}
          onChange={(event) => setExample(event.target.value)}
          placeholder="Ex: I feel overwhelmed with work today."
          className="h-12 rounded-lg border-none bg-slate-50 font-medium placeholder:text-slate-300 focus:ring-2 focus:ring-blue-500/20"
        />
      </div>

      <Button
        type="submit"
        disabled={loading}
        className="mt-4 flex h-11 w-full items-center gap-2 rounded-lg bg-blue-600 text-sm font-medium text-white transition-colors hover:bg-blue-700"
      >
        <Plus className="h-4 w-4" />
        {loading ? 'Salvando...' : 'Salvar palavra'}
      </Button>
    </form>
  )
}
