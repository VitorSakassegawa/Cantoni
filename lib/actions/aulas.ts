'use server'

import { startOfMonth } from 'date-fns'
import { revalidatePath } from 'next/cache'
import { requireLessonAccess, requireProfessor } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase/server'
import { ContractService } from '@/lib/services/contract-service'
import {
  buildLessonInviteDescription,
  buildLessonInviteTitle,
  criarEventoMeet,
  deletarEventoCalendar,
} from '@/lib/google-calendar'
import { enviarConfirmacaoRemarcacao } from '@/lib/resend'
import { horasAteAula, formatDateTime } from '@/lib/utils'
import { logActivityBestEffort } from '@/lib/activity-log'
import { registerStudentActivityBestEffort } from '@/lib/streak'
import { getXpReward } from '@/lib/gamification'
import {
  assertLessonIsOpen,
  evaluateMonthlyRescheduleLimit,
  parseFutureLessonDate,
} from '@/lib/lesson-reschedule'

type ContractStudentProfile = {
  email?: string | null
  full_name?: string | null
  nivel?: string | null
}

type CompletedLessonContractRow = {
  contrato_id: number | null
  contratos?: {
    aluno_id?: string | null
  } | null
}

export async function cancelarAula(aulaId: number) {
  const { user, aula, contrato, isProfessor, serviceSupabase } = await requireLessonAccess(aulaId, {
    allowProfessor: true,
    allowStudentOwner: true,
  })

  assertLessonIsOpen(aula.status)

  const horas = horasAteAula(aula.data_hora)
  const avisoSuficiente = horas >= 2

  let novoStatus: string
  let aulasDadas = contrato.aulas_dadas
  let aulasRestantes = contrato.aulas_restantes

  if (avisoSuficiente) {
    novoStatus = 'cancelada'
    if (aula.google_event_id) {
      const res = await deletarEventoCalendar(aula.google_event_id)
      if (!res.success) {
        console.warn('cancelarAula: Google Calendar sync failed, but proceeding with DB update.')
      }
    }
  } else {
    const result = await ContractService.cancelarAulaComPenalidade(aulaId, contrato, aula)
    novoStatus = 'dada'
    aulasDadas = result.aulasDadas
    aulasRestantes = result.aulasRestantes
  }

  const { error: updateError } = await serviceSupabase
    .from('aulas')
    .update({
      status: novoStatus,
      aviso_horas_antecedencia: Math.max(0, horas),
    })
    .eq('id', aulaId)

  if (updateError) {
    throw new Error('Erro ao atualizar status da aula')
  }

  revalidatePath('/professor')
  revalidatePath(`/professor/alunos/${contrato.aluno_id}`)
  revalidatePath('/aluno')

  await logActivityBestEffort({
    actorUserId: user.id,
    targetUserId: contrato.aluno_id,
    contractId: contrato.id,
    lessonId: aulaId,
    eventType: 'lesson.cancelled',
    title: novoStatus === 'cancelada' ? 'Aula cancelada' : 'Aula encerrada com penalidade',
    description: isProfessor
      ? `O professor cancelou a aula marcada para ${formatDateTime(aula.data_hora)}.`
      : `O aluno cancelou a aula marcada para ${formatDateTime(aula.data_hora)}.`,
    severity: novoStatus === 'cancelada' ? 'info' : 'warning',
  })

  return { success: true, status: novoStatus, aulasDadas, aulasRestantes }
}

export async function remarcarAula(aulaId: number, novaDataHora: string) {
  // Professor only. Students go through solicitarRemarcacao, which needs the
  // professor's approval and consumes the monthly reschedule quota.
  const { user, aula, contrato, isProfessor, serviceSupabase } = await requireLessonAccess(aulaId, {
    allowProfessor: true,
    allowStudentOwner: false,
  })

  assertLessonIsOpen(aula.status)
  const novaData = parseFutureLessonDate(novaDataHora)
  const novaDataIso = novaData.toISOString()

  const plano = contrato.planos
  const aluno = (contrato.profiles || null) as ContractStudentProfile | null
  const mes = startOfMonth(new Date(aula.data_hora))
  const mesStr = mes.toISOString().split('T')[0]

  const { data: remarcacao } = await serviceSupabase
    .from('remarcacoes_mes')
    .select('*')
    .eq('aluno_id', contrato.aluno_id)
    .eq('mes', mesStr)
    .single()

  const qtdAtual = remarcacao?.quantidade || 0
  const isResolvingConflict =
    aula.status === 'pendente_remarcacao' || aula.status === 'pendente_remarcacao_rejeitada'

  const rescheduleCheck = evaluateMonthlyRescheduleLimit({
    monthlyLimit: plano?.remarca_max_mes ?? 0,
    currentCount: qtdAtual,
    isProfessor,
    isResolvingConflict,
  })

  if (!rescheduleCheck.allowed) {
    throw new Error(rescheduleCheck.message)
  }

  if (!aluno?.email || !aluno.full_name) {
    throw new Error('Dados do aluno não encontrados para remarcação')
  }

  let novoEventId = ''
  let novoMeetLink = ''

  try {
    const portalUrl = `${process.env.NEXT_PUBLIC_APP_URL}/professor/alunos/${contrato.aluno_id}`
    const resMeet = await criarEventoMeet({
      titulo: buildLessonInviteTitle({
        studentName: aluno.full_name,
        isRescheduled: true,
      }),
      dataHora: novaData,
      emailAluno: aluno.email,
      emailProfessor: process.env.RESEND_FROM_EMAIL!,
      descricao: buildLessonInviteDescription({
        studentName: aluno.full_name,
        level: contrato.nivel_atual || aluno.nivel,
        book: contrato.livro_atual,
        portalUrl,
        isRescheduled: true,
      }),
    })

    if (resMeet.success) {
      novoEventId = resMeet.eventId
      novoMeetLink = resMeet.meetLink

      if (aula.google_event_id) {
        await deletarEventoCalendar(aula.google_event_id)
      }
    } else {
      console.warn('remarcarAula: Google Meet creation failed. Proceeding without link.')
    }
  } catch (error) {
    console.error('Google Calendar error:', error)
  }

  // Insert the replacement first: if it fails, the original lesson is untouched.
  const { data: novaAula, error: insertError } = await serviceSupabase
    .from('aulas')
    .insert({
      contrato_id: aula.contrato_id,
      // null, never '': the column is unique, so a second lesson without a
      // calendar event would collide on the empty string.
      google_event_id: novoEventId || null,
      data_hora: novaDataIso,
      duracao_minutos: 45,
      status: 'agendada',
      remarcada_de: aulaId,
      meet_link: novoMeetLink,
      motivo_remarcacao: aula.motivo_remarcacao
        ? `${aula.motivo_remarcacao} (Original: ${formatDateTime(aula.data_hora)})`
        : `${isProfessor ? 'Remarcado pelo professor' : 'Solicitado pelo aluno'} (Original: ${formatDateTime(aula.data_hora)})`,
    })
    .select()
    .single()

  if (insertError || !novaAula) {
    console.error('remarcarAula: insert failed:', insertError)
    throw new Error('Erro ao criar nova aula')
  }

  const { error: originalUpdateError } = await serviceSupabase
    .from('aulas')
    .update({ status: 'remarcada', data_hora_solicitada: null })
    .eq('id', aulaId)

  if (originalUpdateError) {
    // Roll the replacement back so the lesson is not duplicated.
    console.error('remarcarAula: original update failed:', originalUpdateError)
    await serviceSupabase.from('aulas').delete().eq('id', novaAula.id)
    throw new Error('Erro ao remarcar a aula')
  }

  // Best-effort: the reschedule already persisted above. A mail failure must
  // NOT throw here, or the action would report failure after the new lesson was
  // created and the professor could reschedule again (duplicate lesson).
  try {
    await enviarConfirmacaoRemarcacao({
      to: aluno.email,
      nomeAluno: aluno.full_name,
      dataAntiga: formatDateTime(aula.data_hora),
      dataNova: formatDateTime(novaDataIso),
      meetLink: novoMeetLink,
    })
  } catch (emailError) {
    console.error('Reschedule confirmation email failed:', emailError)
  }

  revalidatePath('/professor')
  revalidatePath(`/professor/alunos/${contrato.aluno_id}`)
  revalidatePath('/aluno')

  await logActivityBestEffort({
    actorUserId: user.id,
    targetUserId: contrato.aluno_id,
    contractId: contrato.id,
    lessonId: novaAula.id,
    eventType: 'lesson.rescheduled',
    title: 'Aula remarcada com sucesso',
    description: `A aula de ${formatDateTime(aula.data_hora)} foi remarcada para ${formatDateTime(novaDataIso)}.`,
    severity: 'success',
    metadata: {
      originalLessonId: aulaId,
      originalDateTime: aula.data_hora,
      newDateTime: novaDataIso,
      requestedBy: isProfessor ? 'professor' : 'student',
    },
  })

  return { success: true, novaAula }
}

export async function solicitarRemarcacao(aulaId: number, novaDataHora: string) {
  const { user, aula, contrato, serviceSupabase } = await requireLessonAccess(aulaId, {
    allowProfessor: false,
    allowStudentOwner: true,
  })

  const plano = contrato.planos

  if (contrato.aluno_id !== user.id) {
    throw new Error('Apenas o aluno pode solicitar remarcação')
  }

  assertLessonIsOpen(aula.status)
  const isoData = parseFutureLessonDate(novaDataHora).toISOString()

  const mes = startOfMonth(new Date(aula.data_hora))
  const mesStr = mes.toISOString().split('T')[0]

  const { data: remarcacao } = await serviceSupabase
    .from('remarcacoes_mes')
    .select('*')
    .eq('aluno_id', contrato.aluno_id)
    .eq('mes', mesStr)
    .single()

  const qtdAtual = remarcacao?.quantidade || 0
  const isResolvingConflict =
    aula.status === 'pendente_remarcacao' || aula.status === 'pendente_remarcacao_rejeitada'

  const rescheduleCheck = evaluateMonthlyRescheduleLimit({
    monthlyLimit: plano?.remarca_max_mes ?? 0,
    currentCount: qtdAtual,
    isResolvingConflict,
  })

  if (!rescheduleCheck.allowed) {
    throw new Error(rescheduleCheck.message)
  }

  // A first request must come before the lesson starts; otherwise a student
  // could push back a lesson that already took place but was not closed yet.
  if (!isResolvingConflict && horasAteAula(aula.data_hora) <= 0) {
    throw new Error('Esta aula já passou e não pode mais ser remarcada.')
  }

  const { error: updateError } = await serviceSupabase
    .from('aulas')
    .update({
      status: 'pendente_remarcacao',
      data_hora_solicitada: isoData,
    })
    .eq('id', aulaId)
    .select()
    .single()

  if (updateError) {
    console.error('[solicitarRemarcacao] Erro no update:', updateError)
    throw new Error(`Erro ao solicitar remarcação: ${updateError.message}`)
  }

  if (!isResolvingConflict) {
    await serviceSupabase.from('remarcacoes_mes').upsert(
      {
        aluno_id: contrato.aluno_id,
        mes: mesStr,
        quantidade: qtdAtual + 1,
      },
      { onConflict: 'aluno_id,mes' }
    )
  }

  revalidatePath('/professor')
  revalidatePath(`/professor/alunos/${contrato.aluno_id}`)
  revalidatePath('/aluno')

  await logActivityBestEffort({
    actorUserId: user.id,
    targetUserId: contrato.aluno_id,
    contractId: contrato.id,
    lessonId: aulaId,
    eventType: 'lesson.reschedule_requested',
    title: 'Solicitação de remarcação enviada',
    description: `O aluno solicitou trocar ${formatDateTime(aula.data_hora)} por ${formatDateTime(isoData)}.`,
    severity: 'warning',
  })

  return { success: true }
}

export async function concluirAula(aulaId: number) {
  await requireProfessor()
  const result = await ContractService.concluirAula(aulaId, '')

  if (result.alreadyConcluded) {
    return { success: true, xpAwarded: getXpReward('lessonComplete') }
  }

  const contrato = (
    await (await createServiceClient())
      .from('aulas')
      .select('contrato_id, contratos(aluno_id)')
      .eq('id', aulaId)
      .single()
  ).data as CompletedLessonContractRow | null

  revalidatePath('/professor')
  if (contrato?.contratos?.aluno_id) {
    revalidatePath(`/professor/alunos/${contrato.contratos.aluno_id}`)
  }
  revalidatePath('/aluno')

  await logActivityBestEffort({
    targetUserId: contrato?.contratos?.aluno_id,
    contractId: contrato?.contrato_id,
    lessonId: aulaId,
    eventType: 'lesson.completed',
    title: 'Aula concluída',
    description: 'A aula foi marcada como dada e o progresso do contrato foi atualizado.',
    severity: 'success',
  })

  if (contrato?.contratos?.aluno_id) {
    await registerStudentActivityBestEffort(contrato.contratos.aluno_id)
  }

  return { success: true, xpAwarded: getXpReward('lessonComplete'), ...result }
}

// Marks a no-show: the credit is consumed (same financial treatment as a late
// cancellation) but the status stays distinguishable for attendance analytics.
export async function marcarFalta(aulaId: number) {
  const { aula, contrato, serviceSupabase } = await requireLessonAccess(aulaId, {
    allowProfessor: true,
    allowStudentOwner: false,
  })

  if (aula.status === 'dada' || aula.status === 'falta') {
    return { success: true, alreadyResolved: true }
  }

  const result = await ContractService.cancelarAulaComPenalidade(aulaId, contrato, aula, 'falta')

  if (aula.google_event_id) {
    const res = await deletarEventoCalendar(aula.google_event_id)
    if (!res.success) {
      console.warn('marcarFalta: Google Calendar sync failed, but proceeding.')
    }
    await serviceSupabase.from('aulas').update({ google_event_id: null }).eq('id', aulaId)
  }

  revalidatePath('/professor')
  revalidatePath(`/professor/alunos/${contrato.aluno_id}`)
  revalidatePath('/aluno')

  await logActivityBestEffort({
    targetUserId: contrato.aluno_id,
    contractId: contrato.id,
    lessonId: aulaId,
    eventType: 'lesson.no_show',
    title: 'Falta registrada',
    description: `O aluno não compareceu à aula de ${formatDateTime(aula.data_hora)}; 1 crédito foi descontado.`,
    severity: 'warning',
  })

  return { success: true, ...result }
}

export async function rejeitarRemarcacao(aulaId: number, justificativa: string) {
  const { user } = await requireProfessor()
  const serviceSupabase = await createServiceClient()

  const { data: aula } = await serviceSupabase
    .from('aulas')
    .select('*, contratos(aluno_id)')
    .eq('id', aulaId)
    .single()

  if (!aula) {
    throw new Error('Aula não encontrada')
  }

  const { error } = await serviceSupabase
    .from('aulas')
    .update({
      status: 'pendente_remarcacao_rejeitada',
      justificativa_professor: justificativa,
      data_hora_solicitada: null,
    })
    .eq('id', aulaId)

  if (error) {
    throw new Error('Erro ao rejeitar remarcação')
  }

  revalidatePath('/professor')
  if (aula.contratos?.aluno_id) {
    revalidatePath(`/professor/alunos/${aula.contratos.aluno_id}`)
  }
  revalidatePath('/aluno')

  await logActivityBestEffort({
    actorUserId: user.id,
    targetUserId: aula.contratos?.aluno_id,
    contractId: aula.contrato_id,
    lessonId: aulaId,
    eventType: 'lesson.reschedule_rejected',
    title: 'Solicitação de remarcação rejeitada',
    description: justificativa
      ? `A remarcação foi rejeitada com a justificativa: ${justificativa}`
      : 'A solicitação de remarcação foi rejeitada pelo professor.',
    severity: 'warning',
  })

  return { success: true }
}
