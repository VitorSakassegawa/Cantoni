'use server'

import { requireLessonAccess } from '@/lib/auth'
import { stripTeacherOnlySections } from '@/lib/lesson-summary-filter'

/** Full lesson notes, transcript included. Teacher only. */
export async function getLessonNotes(aulaId: number) {
  const { aula } = await requireLessonAccess(aulaId, {
    allowProfessor: true,
    allowStudentOwner: false,
  })

  return aula.class_notes ?? ''
}

/** AI summary of a lesson. Students get it without the teacher-only sections. */
export async function getLessonSummary(aulaId: number) {
  const { isProfessor, serviceSupabase } = await requireLessonAccess(aulaId, {
    allowProfessor: true,
    allowStudentOwner: true,
  })

  const { data, error } = await serviceSupabase
    .from('aulas')
    .select('ai_summary_pt, ai_summary_en')
    .eq('id', aulaId)
    .single()

  if (error) throw error

  const forReader = (summary: string | null) =>
    isProfessor ? (summary ?? '') : stripTeacherOnlySections(summary)

  return { pt: forReader(data.ai_summary_pt), en: forReader(data.ai_summary_en) }
}
