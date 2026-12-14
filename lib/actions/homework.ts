'use server'

import { requireLessonAccess } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { registerStudentActivityBestEffort } from '@/lib/streak'
import { getXpReward } from '@/lib/gamification'
import {
  HOMEWORK_BUCKET,
  buildHomeworkAttachmentPath,
  resolveHomeworkAttachmentUrl,
  validateHomeworkAttachment,
} from '@/lib/homework-storage'

export async function uploadHomeworkImage(aulaId: number, file: File) {
  const access = await requireLessonAccess(aulaId, {
    allowProfessor: true,
    allowStudentOwner: true,
  })

  validateHomeworkAttachment(file)
  const filePath = buildHomeworkAttachmentPath(aulaId, file.name)

  // Uploaded with the service-role client: the bucket is private and has no
  // client-side policies (migration 20261213140000). Access to this lesson was
  // verified above and the path is generated on the server.
  const { error: uploadError } = await access.serviceSupabase.storage
    .from(HOMEWORK_BUCKET)
    .upload(filePath, file, { contentType: file.type, upsert: false })

  if (uploadError) {
    throw uploadError
  }

  // Access was verified by requireLessonAccess above. The service client is
  // required here: students have no UPDATE policy on `aulas`, so with their own
  // client this write matched zero rows without an error and the upload was
  // reported as a success while nothing was linked to the lesson.
  const { data: updatedLesson, error: updateError } = await access.serviceSupabase
    .from('aulas')
    .update({
      homework_image_url: filePath,
      homework_completed: true,
    })
    .eq('id', aulaId)
    .select('id')
    .maybeSingle()

  if (updateError) {
    throw updateError
  }

  if (!updatedLesson) {
    throw new Error('Não foi possível vincular o arquivo à aula.')
  }

  const alunoId = access.contrato?.aluno_id
  if (alunoId) {
    await registerStudentActivityBestEffort(alunoId)
  }

  revalidatePath('/aluno')
  revalidatePath('/professor/aulas')
  revalidatePath('/aluno/aulas')
  const signedUrl = await resolveHomeworkAttachmentUrl(access.serviceSupabase, filePath)

  return { success: true, url: signedUrl, xpAwarded: getXpReward('homeworkComplete') }
}

export async function updateLessonHomework(
  aulaId: number,
  data: {
    homework?: string
    has_homework?: boolean
    homework_type?: 'regular' | 'esl_brains' | 'evolve'
    homework_link?: string
    homework_due_date?: string
    meet_link?: string
    class_notes?: string
    ai_summary_sent?: boolean
  }
) {
  await requireLessonAccess(aulaId, {
    allowProfessor: true,
    allowStudentOwner: false,
  })

  const supabase = await createClient()
  const sanitizedData = {
    ...data,
    homework_due_date: data.homework_due_date === '' ? null : data.homework_due_date,
  }

  const { error } = await supabase.from('aulas').update(sanitizedData).eq('id', aulaId)

  if (error) {
    throw error
  }

  return { success: true }
}
