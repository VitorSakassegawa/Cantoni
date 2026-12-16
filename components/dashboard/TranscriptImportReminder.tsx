import { createServiceClient } from '@/lib/supabase/server'
import Section from './Section'
import ManualTranscriptImportButton from './ManualTranscriptImportButton'
import { formatDateOnly } from '@/lib/utils'

type PendingLessonProfile = { full_name?: string | null }
type PendingLesson = {
  id: number
  data_hora: string
  contratos?: { profiles?: PendingLessonProfile | PendingLessonProfile[] | null } | null
}

function studentName(lesson: PendingLesson) {
  const profile = Array.isArray(lesson.contratos?.profiles)
    ? lesson.contratos?.profiles[0]
    : lesson.contratos?.profiles
  return profile?.full_name || 'Aluno'
}

/**
 * In-app reminder for the professor: lessons that already happened (have a Meet
 * link, no AI summary yet) and need the transcript import run. This stands in
 * for an automatic schedule, which the Vercel Hobby plan can't provide.
 */
export default async function TranscriptImportReminder() {
  // Service role: the filter on ai_summary_pt needs a column sessions cannot read.
  // Rendered only by the professor's home, which checks the role.
  const serviceSupabase = await createServiceClient()
  const now = new Date()
  const since = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000).toISOString()
  const until = new Date(now.getTime() - 30 * 60 * 1000).toISOString()

  const { data } = await serviceSupabase
    .from('aulas')
    .select('id, data_hora, contratos(profiles(full_name))')
    .not('meet_link', 'is', null)
    .is('ai_summary_pt', null)
    .lte('data_hora', until)
    .gte('data_hora', since)
    .in('status', ['agendada', 'confirmada', 'dada'])
    .order('data_hora', { ascending: false })
    .limit(20)

  const pending = (data || []) as PendingLesson[]
  if (pending.length === 0) {
    return null
  }

  const names = [...new Set(pending.slice(0, 4).map((lesson) => `${studentName(lesson)} (${formatDateOnly(lesson.data_hora)})`))]
  const hidden = pending.length - Math.min(4, pending.length)
  const isSingle = pending.length === 1

  return (
    <Section title="Transcrições pendentes">
      <div className="space-y-3 border-t border-slate-200 pt-3">
        <p className="text-sm text-slate-600">
          {pending.length} aula{isSingle ? ' terminou' : 's terminaram'} sem resumo, tarefa e flashcards:{' '}
          {names.join(', ')}
          {hidden > 0 ? ` e mais ${hidden}` : ''}.
        </p>
        <ManualTranscriptImportButton compact />
      </div>
    </Section>
  )
}
