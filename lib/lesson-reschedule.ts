export type RescheduleLimitCheckInput = {
  monthlyLimit: number
  currentCount: number
  isProfessor?: boolean
  isResolvingConflict?: boolean
}

export type RescheduleLimitCheckResult = {
  allowed: boolean
  message?: string
}

export function evaluateMonthlyRescheduleLimit({
  monthlyLimit,
  currentCount,
  isProfessor = false,
  isResolvingConflict = false,
}: RescheduleLimitCheckInput): RescheduleLimitCheckResult {
  if (isProfessor || isResolvingConflict) {
    return { allowed: true }
  }

  if (currentCount >= monthlyLimit) {
    return {
      allowed: false,
      message: `Você já usou o limite de ${monthlyLimit} remarcação(ões) deste mês.`,
    }
  }

  return { allowed: true }
}

/** Statuses in which a lesson has not happened yet and can still be changed. */
export const OPEN_LESSON_STATUSES = [
  'agendada',
  'confirmada',
  'pendente_remarcacao',
  'pendente_remarcacao_rejeitada',
] as const

export function isOpenLessonStatus(status: string | null | undefined) {
  return (OPEN_LESSON_STATUSES as readonly string[]).includes(status ?? '')
}

/**
 * A lesson that was already given, missed, cancelled or rescheduled is final.
 * Without this check a student could reopen a completed lesson and get the
 * credit back.
 */
export function assertLessonIsOpen(status: string | null | undefined) {
  if (!isOpenLessonStatus(status)) {
    throw new Error('Esta aula já foi encerrada e não pode mais ser alterada.')
  }
}

/**
 * The class time is over but nobody closed the lesson. Only the teacher knows
 * whether it was given or missed, so it waits for them instead of looking like a
 * future one. A lesson in progress still counts as upcoming (the student needs
 * the Meet link).
 */
export function isAwaitingCompletion(
  lesson: { status: string; data_hora: string; duracao_minutos?: number | null },
  now: Date = new Date()
) {
  if (!['agendada', 'confirmada'].includes(lesson.status)) return false
  return new Date(lesson.data_hora).getTime() + (lesson.duracao_minutos || 45) * 60_000 <= now.getTime()
}

/**
 * Cancelling late counts as a given lesson, so a student could spend a credit on
 * a class that already happened. From its start on, only the teacher changes it.
 */
export function assertStudentCanCancel(dataHora: string, now: Date = new Date()) {
  if (new Date(dataHora).getTime() <= now.getTime()) {
    throw new Error('Esta aula já começou ou já passou. Fale com o professor para alterá-la.')
  }
}

/** Parses the requested new date and requires it to be a valid future instant. */
export function parseFutureLessonDate(value: unknown, now: Date = new Date()) {
  const parsed = typeof value === 'string' || value instanceof Date ? new Date(value) : null

  if (!parsed || Number.isNaN(parsed.getTime())) {
    throw new Error('Data da remarcação inválida.')
  }

  if (parsed.getTime() <= now.getTime()) {
    throw new Error('A nova data precisa ser no futuro.')
  }

  return parsed
}
