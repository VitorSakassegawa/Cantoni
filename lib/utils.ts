import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { addDays, isBefore, isWeekend } from 'date-fns'
import { FERIADOS_NACIONAIS } from './constants/holidays'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function getFifthBusinessDay(year: number, month: number): Date {
  let date = new Date(year, month - 1, 1)
  let count = 0
  while (count < 5) {
    if (!isWeekend(date)) count++
    if (count < 5) date = addDays(date, 1)
  }
  return date
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value)
}

function parseCalendarDate(date: string | Date): Date {
  if (date instanceof Date) {
    return date
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const [year, month, day] = date.split('-').map(Number)
    return new Date(year, month - 1, day, 12, 0, 0)
  }

  return new Date(date)
}

export function formatDate(date: string | Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Sao_Paulo',
  }).format(parseCalendarDate(date))
}

export function formatDateTime(date: string | Date | null | undefined): string {
  if (!date) return 'Não informada'
  const d = new Date(date)
  if (Number.isNaN(d.getTime()) || d.getTime() === 0) return 'Não informada'

  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(d)
}

export function formatDateOnly(dateStr: string | null | undefined): string {
  if (!dateStr) return 'Não inf.'
  const [y, m, d] = dateStr.split('T')[0].split('-')
  if (!y || !m || !d) return 'Não inf.'
  return `${d}/${m}/${y}`
}

export function horasAteAula(dataHora: string): number {
  const now = new Date()
  const aula = new Date(dataHora)
  return (aula.getTime() - now.getTime()) / (1000 * 60 * 60)
}

export function getSemestreAtual(): {
  semestre: 'jan-jun' | 'jul-dez'
  ano: number
  inicio: Date
  fim: Date
} {
  const now = new Date()
  const mes = now.getMonth() + 1
  const ano = now.getFullYear()
  if (mes <= 6) {
    return { semestre: 'jan-jun', ano, inicio: new Date(ano, 0, 1), fim: new Date(ano, 5, 30) }
  }
  return { semestre: 'jul-dez', ano, inicio: new Date(ano, 6, 1), fim: new Date(ano, 11, 31) }
}

export function isHoliday(date: Date, customHolidays: string[] = []) {
  const dateStr = date.toISOString().split('T')[0]
  return FERIADOS_NACIONAIS.includes(dateStr) || customHolidays.includes(dateStr)
}

export function gerarGradeAulas(
  dataInicio: Date,
  dataFim: Date,
  diaDaSemana: number[],
  totalAulas?: number,
  customHolidays: string[] = []
): Date[] {
  const aulas: Date[] = []
  let current = new Date(dataInicio)

  // Limite de segurança de 1 ano.
  const maxSearch = addDays(dataInicio, 366)
  const limitDate = isBefore(dataFim, maxSearch) ? dataFim : maxSearch

  while (current <= limitDate) {
    if (diaDaSemana.includes(current.getDay()) && !isHoliday(current, customHolidays)) {
      aulas.push(new Date(current))
    }
    if (totalAulas && aulas.length >= totalAulas) break
    current = addDays(current, 1)
  }
  return aulas
}

export function findContractEndDateForLessons(
  dataInicio: Date,
  diaDaSemana: number[],
  totalAulas: number,
  customHolidays: string[] = [],
  maxDays = 366
): Date {
  const lessons = gerarGradeAulas(
    dataInicio,
    addDays(dataInicio, maxDays),
    diaDaSemana,
    totalAulas,
    customHolidays
  )

  return lessons[lessons.length - 1] || new Date(dataInicio)
}

export function maskCPF(value: string): string {
  const cleanValue = value.replace(/\D/g, '')
  return cleanValue
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})/, '$1-$2')
    .replace(/(-\d{2})\d+?$/, '$1')
}

export function maskPhone(value: string): string {
  const cleanValue = value.replace(/\D/g, '')
  if (cleanValue.length <= 10) {
    return cleanValue
      .replace(/(\d{2})(\d)/, '($1) $2')
      .replace(/(\d{4})(\d)/, '$1-$2')
      .replace(/(-\d{4})\d+?$/, '$1')
  }
  return cleanValue
    .replace(/(\d{2})(\d)/, '($1) $2')
    .replace(/(\d{5})(\d)/, '$1-$2')
    .replace(/(-\d{4})\d+?$/, '$1')
}

export function maskDate(value: string): string {
  const cleanValue = value.replace(/\D/g, '')
  return cleanValue
    .replace(/(\d{2})(\d)/, '$1/$2')
    .replace(/(\d{2})(\d)/, '$1/$2')
    .replace(/(\/\d{4})\d+?$/, '$1')
}

export function maskCurrency(value: string): string {
  const cleanValue = value.replace(/\D/g, '')
  const numberValue = parseFloat(cleanValue) / 100
  if (Number.isNaN(numberValue)) return ''
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(numberValue)
}

/** Contract levels are stored as keys such as `a1_beginner`; people read "A1". */
export function formatLevel(level: string | null | undefined) {
  if (!level) return ''
  if (level === 'b1_intermediate') return 'B1+'
  return /^[abc][12](_|$)/i.test(level) ? level.slice(0, 2).toUpperCase() : level
}
