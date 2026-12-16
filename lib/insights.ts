import { differenceInCalendarDays, isBefore, parseISO } from 'date-fns'
import { getEffectivePaymentStatus } from '@/lib/payments'
import type { StudentContractSummary } from '@/lib/dashboard-types'

export type InsightSeverity = 'info' | 'warning' | 'success'

export interface FeedItem {
  id: string
  title: string
  description: string
  severity: InsightSeverity
  meta?: string
  href?: string
  actionLabel?: string
}

export interface RenewalCandidate {
  contractId: number
  studentId: string
  studentName: string
  daysRemaining: number
  progressPct: number
  severity: InsightSeverity
}

export interface AttentionCandidate {
  contractId: number
  studentId: string
  studentName: string
  score: number
  reasons: string[]
}

export function getStudentRemarkBlockReason(input: {
  isProfessor?: boolean
  status?: string | null
  hasRequestedDate?: boolean
  monthlyRescheduleCount?: number
  monthlyRescheduleLimit?: number | null
}) {
  if (input.isProfessor) {
    return null
  }

  if (input.status === 'pendente_remarcacao' && input.hasRequestedDate) {
    return 'Você já tem uma solicitação de remarcação aguardando análise do professor.'
  }

  if (
    typeof input.monthlyRescheduleLimit === 'number' &&
    (input.monthlyRescheduleCount || 0) >= input.monthlyRescheduleLimit &&
    input.status !== 'pendente_remarcacao' &&
    input.status !== 'pendente_remarcacao_rejeitada'
  ) {
    return `Limite mensal de ${input.monthlyRescheduleLimit} remarcação(ões) já utilizado.`
  }

  return null
}

export function getDaysRemaining(dateValue?: string | null, now: Date = new Date()) {
  if (!dateValue) {
    return null
  }

  const parsed = parseISO(dateValue)
  if (Number.isNaN(parsed.getTime())) {
    return null
  }

  return differenceInCalendarDays(parsed, now)
}

export function buildRenewalCandidate(
  contract: StudentContractSummary,
  now: Date = new Date()
): RenewalCandidate | null {
  if (!contract.aluno_id) {
    return null
  }

  const daysRemaining = getDaysRemaining(contract?.data_fim, now)
  if (daysRemaining === null || daysRemaining < 0 || daysRemaining > 30) {
    return null
  }

  const progressPct = contract?.aulas_totais
    ? Math.round(((contract.aulas_dadas || 0) / contract.aulas_totais) * 100)
    : 0

  return {
    contractId: contract.id,
    studentId: contract.aluno_id,
    studentName: contract.profiles?.full_name || 'Aluno',
    daysRemaining,
    progressPct,
    severity: daysRemaining <= 14 || progressPct >= 85 ? 'warning' : 'info',
  }
}

export function buildAttentionCandidate(
  contract: StudentContractSummary & {
    pagamentos?: Array<{
      status?: string | null
      data_vencimento?: string | null
      data_pagamento?: string | null
      mercadopago_status?: string | null
    }> | null
  },
  options?: {
    remarcacoesNoMes?: number
    now?: Date
  }
): AttentionCandidate | null {
  if (!contract.aluno_id) {
    return null
  }

  const now = options?.now ?? new Date()
  const reasons: string[] = []
  let score = 0

  const overduePayments =
    contract.pagamentos?.filter((payment) => getEffectivePaymentStatus(payment) === 'atrasado')
      .length || 0
  if (overduePayments > 0) {
    reasons.push(`${overduePayments} ${overduePayments === 1 ? 'pagamento' : 'pagamentos'} em atraso`)
    score += 3
  }

  if (contract.status_financeiro === 'pendente') {
    reasons.push('financeiro pendente')
    score += 2
  }

  const daysRemaining = getDaysRemaining(contract.data_fim, now)
  if (daysRemaining !== null && daysRemaining <= 14) {
    const days = Math.abs(daysRemaining)
    const daysLabel = `${days} ${days === 1 ? 'dia' : 'dias'}`
    reasons.push(
      daysRemaining < 0
        ? `contrato vencido há ${daysLabel}`
        : daysRemaining === 0
          ? 'contrato termina hoje'
          : `contrato termina em ${daysLabel}`
    )
    score += 2
  }

  const streak = contract.profiles?.streak_count ?? 0
  if (streak <= 2) {
    reasons.push('sequência de estudo baixa')
    score += 1
  }

  const lastActivityDate = contract.profiles?.last_activity_date
  if (lastActivityDate) {
    const parsedActivity = parseISO(`${lastActivityDate}T00:00:00`)
    if (
      !Number.isNaN(parsedActivity.getTime()) &&
      isBefore(parsedActivity, new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000))
    ) {
      reasons.push('sem atividade recente')
      score += 1
    }
  }

  if ((options?.remarcacoesNoMes || 0) >= (contract.planos?.remarca_max_mes || Infinity)) {
    reasons.push('limite de remarcações atingido')
    score += 1
  }

  if (score === 0) {
    return null
  }

  return {
    contractId: contract.id,
    studentId: contract.aluno_id,
    studentName: contract.profiles?.full_name || 'Aluno',
    score,
    reasons,
  }
}

export function buildProfessorNotifications(input: {
  pendingReschedules: number
  lessonsAwaitingCompletion: number
  overduePayments: number
  renewalsSoon: RenewalCandidate[]
  attentionStudents: AttentionCandidate[]
  recentActivityCount: number
}) {
  const items: FeedItem[] = []

  if (input.pendingReschedules > 0) {
    items.push({
      id: 'pending-reschedules',
      title: 'Pedidos de remarcação',
      description:
        input.pendingReschedules === 1
          ? '1 aula espera sua aprovação ou um novo horário.'
          : `${input.pendingReschedules} aulas esperam sua aprovação ou um novo horário.`,
      severity: 'warning',
      href: '/professor#remarcacoes',
      actionLabel: 'Revisar',
    })
  }

  if (input.lessonsAwaitingCompletion > 0) {
    items.push({
      id: 'lessons-awaiting-completion',
      title: 'Aulas aguardando conclusão',
      description:
        input.lessonsAwaitingCompletion === 1
          ? '1 aula já passou. Marque se ela foi concluída ou se o aluno faltou.'
          : `${input.lessonsAwaitingCompletion} aulas já passaram. Marque se foram concluídas ou se o aluno faltou.`,
      severity: 'warning',
      href: '/professor/aulas?grupo=aguardando',
      actionLabel: 'Ver aulas',
    })
  }

  if (input.overduePayments > 0) {
    items.push({
      id: 'overdue-payments',
      title: 'Pagamentos em atraso',
      description:
        input.overduePayments === 1
          ? '1 parcela vencida para cobrar.'
          : `${input.overduePayments} parcelas vencidas para cobrar.`,
      severity: 'warning',
      href: '/professor/pagamentos',
      actionLabel: 'Abrir financeiro',
    })
  }

  if (input.renewalsSoon.length > 0) {
    items.push({
      id: 'renewals-soon',
      title: 'Contratos próximos da renovação',
      description: `${input.renewalsSoon.length} contrato(s) terminam nos próximos 30 dias.`,
      severity: 'info',
      href: `/professor/alunos/${input.renewalsSoon[0].studentId}`,
      actionLabel: 'Ver prioridade',
    })
  }

  if (input.attentionStudents.length > 0) {
    items.push({
      id: 'attention-students',
      title: 'Alunos exigindo atenção do professor',
      description: `${input.attentionStudents.length} aluno(s) têm sinais de risco operacional ou pedagógico.`,
      severity: 'info',
      href: `/professor/alunos/${input.attentionStudents[0].studentId}`,
      actionLabel: 'Abrir aluno',
    })
  }

  if (input.recentActivityCount > 0) {
    items.push({
      id: 'recent-activity',
      title: 'Movimentações recentes registradas',
      description: `${input.recentActivityCount} evento(s) recentes estão disponíveis no feed operacional.`,
      severity: 'success',
      href: '/professor#feed-atividade',
      actionLabel: 'Ver feed',
    })
  }

  return items
}
