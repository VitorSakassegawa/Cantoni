/**
 * Calendar helpers pinned to the school's timezone.
 *
 * The server runs in UTC. Anything that answers "what day is it?", "is this
 * overdue?" or "which month does this lesson belong to?" must go through here,
 * otherwise the answer flips at 21:00 in São Paulo.
 *
 * Brazil has had no daylight saving time since 2019, so the offset is fixed.
 */
export const SAO_PAULO_TIME_ZONE = 'America/Sao_Paulo'
export const SAO_PAULO_UTC_OFFSET = '-03:00'

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

const SAO_PAULO_DATE_FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: SAO_PAULO_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Calendar date (YYYY-MM-DD) of an instant as seen in São Paulo. */
export function toSaoPauloDateString(value: Date | string | null | undefined = new Date()) {
  const date = value instanceof Date ? value : new Date(value ?? Date.now())
  return SAO_PAULO_DATE_FORMAT.format(Number.isNaN(date.getTime()) ? new Date() : date)
}

export function todayInSaoPaulo(now: Date = new Date()) {
  return toSaoPauloDateString(now)
}

/** First day (YYYY-MM-01) of the São Paulo month that contains the instant. */
export function saoPauloMonthStart(value: Date | string = new Date()) {
  return `${toSaoPauloDateString(value).slice(0, 7)}-01`
}

/** Last day (YYYY-MM-DD) of the São Paulo month that contains the instant. */
export function saoPauloMonthEnd(value: Date | string = new Date()) {
  const [year, month] = toSaoPauloDateString(value).split('-').map(Number)
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
}

/** Reads a date-only string without going through a timezone conversion. */
export function parseDateOnly(value: string | null | undefined) {
  const match = DATE_ONLY_PATTERN.exec(String(value ?? '').slice(0, 10))
  if (!match) {
    return null
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const probe = new Date(Date.UTC(year, month - 1, day))
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    return null
  }

  return { year, month, day }
}

/** A due date is overdue only from the day AFTER it, in São Paulo. */
export function isDueDatePast(dueDate: string | null | undefined, now: Date = new Date()) {
  const parsed = parseDateOnly(dueDate)
  if (!parsed) {
    return false
  }

  return String(dueDate).slice(0, 10) < todayInSaoPaulo(now)
}

/** Instant range covering one or more São Paulo calendar days. */
export function saoPauloDayRange(startDate: string, endDate: string = startDate) {
  if (!parseDateOnly(startDate) || !parseDateOnly(endDate)) {
    throw new Error('Data inválida')
  }

  return {
    start: `${startDate.slice(0, 10)}T00:00:00.000${SAO_PAULO_UTC_OFFSET}`,
    end: `${endDate.slice(0, 10)}T23:59:59.999${SAO_PAULO_UTC_OFFSET}`,
  }
}

/** Semester and year of a contract start date, read as a plain calendar date. */
export function getContractPeriod(startDate: string) {
  const parsed = parseDateOnly(startDate)
  if (!parsed) {
    throw new Error('Data de início inválida')
  }

  return {
    semestre: parsed.month <= 6 ? ('jan-jun' as const) : ('jul-dez' as const),
    ano: parsed.year,
  }
}

export function formatSaoPauloDate(value: Date | string) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: SAO_PAULO_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value))
}

export function formatSaoPauloDateTime(value: Date | string) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: SAO_PAULO_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}
