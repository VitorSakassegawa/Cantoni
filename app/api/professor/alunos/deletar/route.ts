import { HOMEWORK_BUCKET, normalizeHomeworkAttachmentReference } from '@/lib/homework-storage'
import { NextRequest, NextResponse } from 'next/server'
import { mapWithConcurrency } from '@/lib/async'
import { logActivityBestEffort } from '@/lib/activity-log'
import { deletarEventoCalendar } from '@/lib/google-calendar'
import { createClient, createServiceClient } from '@/lib/supabase/server'

type DeleteContractSummary = { id: number }
type LessonEventRow = { google_event_id?: string | null }

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user: currentUser },
  } = await supabase.auth.getUser()

  if (!currentUser) {
    return NextResponse.json({ error: 'Nao autenticado' }, { status: 401 })
  }

  const { data: professor } = await supabase.from('profiles').select('role').eq('id', currentUser.id).single()

  if (professor?.role !== 'professor') {
    return NextResponse.json({ error: 'Apenas professores podem deletar alunos' }, { status: 403 })
  }

  const { alunoId } = await request.json()
  if (!alunoId) {
    return NextResponse.json({ error: 'ID do aluno nao fornecido' }, { status: 400 })
  }

  const serviceSupabase = await createServiceClient()

  try {
    const { data: aluno } = await serviceSupabase
      .from('profiles')
      .select('full_name, role')
      .eq('id', alunoId)
      .single()

    if (!aluno) {
      return NextResponse.json({ error: 'Aluno nao encontrado' }, { status: 404 })
    }

    // This route removes students only. It must never delete a professor
    // account, including the caller's own.
    if (aluno.role !== 'aluno' || alunoId === currentUser.id) {
      return NextResponse.json({ error: 'Apenas contas de aluno podem ser removidas' }, { status: 403 })
    }

    const { data: contratos } = await serviceSupabase.from('contratos').select('id').eq('aluno_id', alunoId)
    const contratoIds = ((contratos || []) as DeleteContractSummary[]).map((contrato) => contrato.id)

    await serviceSupabase.from('activity_logs').delete().eq('target_user_id', alunoId)
    await serviceSupabase.from('activity_logs').delete().eq('actor_user_id', alunoId)

    if (contratoIds.length > 0) {
      await serviceSupabase.from('activity_logs').delete().in('contract_id', contratoIds)
    }

    if (contratoIds.length > 0) {
      const { data: aulas } = await serviceSupabase
        .from('aulas')
        .select('google_event_id')
        .in('contrato_id', contratoIds)
        .not('google_event_id', 'is', null)

      const eventIds = ((aulas || []) as LessonEventRow[])
        .map((aula) => aula.google_event_id)
        .filter((eventId): eventId is string => Boolean(eventId))

      await mapWithConcurrency(eventIds, 5, async (eventId) => {
        try {
          await deletarEventoCalendar(eventId)
        } catch (error) {
          console.error(`Erro ao deletar evento ${eventId}`, error)
        }
      })
    }

    // Files are not covered by the database cascade: remove the student's
    // homework attachments from Storage before the rows that point to them go.
    let removedFiles = 0
    if (contratoIds.length > 0) {
      const { data: aulasComArquivo } = await serviceSupabase
        .from('aulas')
        .select('homework_image_url')
        .in('contrato_id', contratoIds)
        .not('homework_image_url', 'is', null)

      const paths = ((aulasComArquivo || []) as Array<{ homework_image_url: string | null }>)
        .map((aula) => normalizeHomeworkAttachmentReference(aula.homework_image_url))
        .filter((path): path is string => Boolean(path) && !/^https?:\/\//i.test(String(path)))

      if (paths.length > 0) {
        const { error: removeError } = await serviceSupabase.storage.from(HOMEWORK_BUCKET).remove(paths)
        if (removeError) {
          console.error('Homework file removal failed:', removeError.message)
          return NextResponse.json(
            { error: 'Nao foi possivel remover os arquivos do aluno. Nada foi excluido; tente novamente.' },
            { status: 500 }
          )
        }
        removedFiles = paths.length
      }
    }

    const { error: deleteAuthErr } = await serviceSupabase.auth.admin.deleteUser(alunoId)

    if (deleteAuthErr) {
      console.error('Auth delete error:', deleteAuthErr)
      return NextResponse.json(
        { error: 'Erro ao deletar usuario do sistema de autenticacao' },
        { status: 500 }
      )
    }

    await logActivityBestEffort({
      actorUserId: currentUser.id,
      // The profile no longer exists, so it cannot be referenced as the target
      // (foreign key); the id is kept in the metadata instead.
      eventType: 'student.deleted',
      title: 'Aluno removido',
      description: `O cadastro de ${aluno.full_name || 'um aluno'} foi removido do sistema.`,
      severity: 'warning',
      metadata: { deletedUserId: alunoId, removedFiles },
    })

    return NextResponse.json({
      success: true,
      message: 'Aluno e todos os dados associados foram removidos com sucesso.',
    })
  } catch (error: unknown) {
    console.error('Global delete error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro interno ao processar a exclusao' },
      { status: 500 }
    )
  }
}
