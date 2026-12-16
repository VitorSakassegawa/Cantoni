'use client'

import { useEffect, useState } from 'react'
import remarkGfm from 'remark-gfm'
import ReactMarkdown from '@/components/ui/markdown'
import { getLessonSummary } from '@/lib/actions/lesson-texts'

/** Summary text, loaded when the dialog that holds it opens. */
export default function LessonSummary({ aulaId, lang }: { aulaId: number; lang: 'pt' | 'en' }) {
  const [summary, setSummary] = useState<{ pt: string; en: string } | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    getLessonSummary(aulaId).then(
      (result) => active && setSummary(result),
      () => active && setFailed(true)
    )
    return () => {
      active = false
    }
  }, [aulaId])

  if (failed) return <p role="alert">Não foi possível carregar o resumo. Feche e abra de novo.</p>
  if (!summary) return <p role="status">Carregando resumo...</p>

  return <ReactMarkdown remarkPlugins={[remarkGfm]}>{summary[lang]}</ReactMarkdown>
}
