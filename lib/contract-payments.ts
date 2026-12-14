import { isDueDatePast } from './dates.ts'
type PendingPaymentInput = {
  id: number
  parcela_num: number | string | null
}

export type InstallmentAmount = {
  installmentNumber: number
  amount: number
}

export type PendingPaymentUpdate = {
  id: number
  valor: number
  forma: string
  data_vencimento: string
}

/**
 * Due date (YYYY-MM-DD) of instalment N: N months after the contract start
 * month, on `dueDay`, clamped to the last day of that month.
 *
 * Pure calendar arithmetic on year/month numbers. It deliberately avoids
 * `Date.setMonth`, which overflows when the start day does not exist in the
 * target month (31 Jan + 1 month = 3 Mar) and used to put two instalments in
 * the same month while skipping another.
 */
export function computeInstallmentDueDate(
  dataInicio: string,
  installmentNumber: number,
  dueDay: number
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dataInicio || '')
  if (!match) {
    throw new Error('Data de início inválida')
  }

  if (!Number.isInteger(installmentNumber) || installmentNumber < 0) {
    throw new Error('Número da parcela inválido')
  }

  if (!Number.isFinite(dueDay) || dueDay < 1 || dueDay > 31) {
    throw new Error('Dia de vencimento inválido')
  }

  const startYear = Number(match[1])
  const startMonthIndex = Number(match[2]) - 1
  const absoluteMonth = startYear * 12 + startMonthIndex + installmentNumber
  const year = Math.floor(absoluteMonth / 12)
  const monthIndex = absoluteMonth % 12
  const lastDayOfMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()
  const day = Math.min(Math.trunc(dueDay), lastDayOfMonth)

  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function splitInstallmentsExact(totalAmount: number, installmentCount: number): InstallmentAmount[] {
  if (!Number.isFinite(totalAmount) || totalAmount < 0) {
    throw new Error('Valor total inválido')
  }

  if (!Number.isInteger(installmentCount) || installmentCount <= 0) {
    throw new Error('Número de parcelas inválido')
  }

  const totalInCents = Math.round(totalAmount * 100)
  const baseInstallmentInCents = Math.floor(totalInCents / installmentCount)
  const remainderInCents = totalInCents - baseInstallmentInCents * installmentCount

  return Array.from({ length: installmentCount }, (_, index) => ({
    installmentNumber: index + 1,
    amount: Number(
      ((baseInstallmentInCents + (index === installmentCount - 1 ? remainderInCents : 0)) / 100).toFixed(2)
    ),
  }))
}

export function buildPendingPaymentUpdates(input: {
  dataInicio: string
  diaVencimento: number
  formaPagamento: string
  unpaidPayments: PendingPaymentInput[]
  remainingAmount: number
}): PendingPaymentUpdate[] {
  const { dataInicio, diaVencimento, formaPagamento, unpaidPayments, remainingAmount } = input

  if (!dataInicio) {
    throw new Error('Data de início é obrigatória')
  }

  if (!Number.isFinite(diaVencimento) || diaVencimento < 1 || diaVencimento > 31) {
    throw new Error('Dia de vencimento inválido')
  }

  if (!Number.isFinite(remainingAmount) || remainingAmount < 0) {
    throw new Error('Saldo restante inválido')
  }

  if (unpaidPayments.length === 0) {
    return []
  }

  const valorBase = Number((remainingAmount / unpaidPayments.length).toFixed(2))
  const totalBase = Number((valorBase * unpaidPayments.length).toFixed(2))
  const remainder = Number((remainingAmount - totalBase).toFixed(2))

  return unpaidPayments.map((pagamento, index) => {
    const parcelaNumero = Number(pagamento.parcela_num)

    if (!Number.isFinite(parcelaNumero) || parcelaNumero <= 0) {
      throw new Error(`Parcela inválida para pagamento ${pagamento.id}`)
    }

    const dataVencimento = computeInstallmentDueDate(dataInicio, parcelaNumero, diaVencimento)

    return {
      id: pagamento.id,
      valor: index === unpaidPayments.length - 1 ? Number((valorBase + remainder).toFixed(2)) : valorBase,
      forma: formaPagamento,
      data_vencimento: dataVencimento,
    }
  })
}

/**
 * True when an instalment the student should already have paid is past its due
 * date. An instalment that is still within its due date is not a pending debt,
 * however many lessons have been given: the due date is what was agreed.
 * Zero-value instalments (contract fully covered by credit) never count.
 */
export function hasOverdueExpectedPayments(
  payments: Array<{
    parcela_num?: number | null
    status?: string | null
    valor?: number | string | null
    data_vencimento?: string | null
  }>,
  currentCycle: number,
  now: Date = new Date()
) {
  return payments.some(
    (payment) =>
      Number(payment.parcela_num || 0) <= currentCycle &&
      payment.status !== 'pago' &&
      Number(payment.valor ?? 0) > 0 &&
      isDueDatePast(payment.data_vencimento, now)
  )
}

/** Instalments worth inserting: a zero-value instalment can never be paid. */
export function dropZeroValueInstallments<T extends { valor: number }>(installments: T[]) {
  return installments.filter((installment) => Number(installment.valor) > 0)
}
