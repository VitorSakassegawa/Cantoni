import { isDueDatePast, toSaoPauloDateString } from './dates.ts'

export { toSaoPauloDateString }

export type LocalPaymentStatus = 'pendente' | 'pago' | 'atrasado' | 'vencido'

export type MercadoPagoAttemptState =
  | 'approved'
  | 'pending'
  | 'failed'
  | 'cancelled'
  | 'refunded'
  | 'charged_back'
  | 'unknown'

// `authorized` means the card was reserved but the money was NOT captured, so
// it must never count as paid. It stays pending until Mercado Pago reports
// `approved`.
const APPROVED_STATUSES = new Set(['approved'])
const PENDING_STATUSES = new Set(['pending', 'in_process', 'in_mediation', 'authorized'])
const FAILED_STATUSES = new Set(['rejected'])
const CANCELLED_STATUSES = new Set(['cancelled'])
const REFUNDED_STATUSES = new Set(['refunded'])
const CHARGEBACK_STATUSES = new Set(['charged_back'])

export function normalizePaymentAmount(value: unknown): number {
  const amount =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? Number(value)
        : Number.NaN

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Invalid payment amount')
  }

  return Number(amount.toFixed(2))
}

export function assertPaymentAmountMatches(expected: unknown, actual: unknown) {
  const normalizedExpected = normalizePaymentAmount(expected)
  const normalizedActual = normalizePaymentAmount(actual)

  if (Math.abs(normalizedExpected - normalizedActual) > 0.01) {
    throw new Error('Payment amount mismatch')
  }
}

export function classifyMercadoPagoStatus(
  status: string | null | undefined
): MercadoPagoAttemptState {
  if (!status) {
    return 'unknown'
  }

  if (APPROVED_STATUSES.has(status)) {
    return 'approved'
  }

  if (PENDING_STATUSES.has(status)) {
    return 'pending'
  }

  if (FAILED_STATUSES.has(status)) {
    return 'failed'
  }

  if (CANCELLED_STATUSES.has(status)) {
    return 'cancelled'
  }

  if (REFUNDED_STATUSES.has(status)) {
    return 'refunded'
  }

  if (CHARGEBACK_STATUSES.has(status)) {
    return 'charged_back'
  }

  return 'unknown'
}

/**
 * A stored PIX code is only worth showing while its charge is still open.
 * Once Mercado Pago cancels, rejects or refunds the attempt (a PIX also
 * expires into "cancelled"), the code is dead and the student must be able
 * to generate a new charge.
 */
export function hasUsablePix(payment: {
  status?: string | null
  mercadopago_status?: string | null
  pix_copia_cola?: string | null
  pix_qrcode_base64?: string | null
}) {
  if (payment.status === 'pago') return false
  if (!payment.pix_copia_cola && !payment.pix_qrcode_base64) return false

  const attempt = classifyMercadoPagoStatus(payment.mercadopago_status)
  return attempt === 'pending' || attempt === 'unknown'
}

export function getMercadoPagoStatusCopy(status: string | null | undefined) {
  switch (classifyMercadoPagoStatus(status)) {
    case 'approved':
      return {
        shortLabel: 'Aprovado',
        detail: 'Pagamento confirmado pelo Mercado Pago.',
      }
    case 'pending':
      return {
        shortLabel: 'Em processamento',
        detail: 'Mercado Pago ainda está aguardando confirmação da tentativa de pagamento.',
      }
    case 'failed':
      return {
        shortLabel: 'Tentativa recusada',
        detail: 'A tentativa mais recente foi recusada. Você pode gerar uma nova tentativa de pagamento.',
      }
    case 'cancelled':
      return {
        shortLabel: 'Cobrança cancelada',
        detail: 'A tentativa de pagamento foi cancelada. Gere uma nova cobrança para continuar.',
      }
    case 'refunded':
      return {
        shortLabel: 'Pagamento estornado',
        detail: 'O pagamento foi estornado. A parcela voltou a ficar em aberto.',
      }
    case 'charged_back':
      return {
        shortLabel: 'Pagamento contestado',
        detail: 'O pagamento foi contestado ou revertido. A parcela requer revisão manual.',
      }
    default:
      return {
        shortLabel: 'Cobrança pendente',
        detail:
          'O código PIX ainda não foi gerado neste portal. Abra a área de pagamentos para gerar uma nova cobrança.',
      }
  }
}

export function resolveLocalPaymentStatus(input: {
  mercadoPagoStatus?: string | null
  currentStatus?: string | null
  dueDate?: string | null
  paidAt?: string | null
  now?: Date
}): LocalPaymentStatus {
  const attemptState = classifyMercadoPagoStatus(input.mercadoPagoStatus)

  if (
    attemptState === 'approved' ||
    ((attemptState === 'unknown' || attemptState === 'pending') &&
      (input.currentStatus === 'pago' || Boolean(input.paidAt)))
  ) {
    return 'pago'
  }

  // Paid outside the processor (recorded by the professor) while an earlier
  // card/PIX attempt had failed or been cancelled: the instalment stays paid.
  // Only a refund or chargeback of an approved payment reopens it.
  if (
    input.currentStatus === 'pago' &&
    (attemptState === 'failed' || attemptState === 'cancelled')
  ) {
    return 'pago'
  }

  if (input.currentStatus === 'vencido') {
    return 'vencido'
  }

  if (!input.dueDate) {
    return input.currentStatus === 'atrasado' ? 'atrasado' : 'pendente'
  }

  // Overdue from the day after the due date, in São Paulo (the server is UTC).
  if (isDueDatePast(input.dueDate, input.now)) {
    return 'atrasado'
  }

  return input.currentStatus === 'atrasado' ? 'atrasado' : 'pendente'
}

export function splitFullName(fullName: string) {
  const [firstName = '', ...rest] = fullName.trim().split(/\s+/)

  return {
    firstName,
    lastName: rest.join(' '),
  }
}

export function getEffectivePaymentStatus(payment: {
  status?: string | null
  data_vencimento?: string | null
  data_pagamento?: string | null
  mercadopago_status?: string | null
}): LocalPaymentStatus {
  return resolveLocalPaymentStatus({
    mercadoPagoStatus: payment.mercadopago_status,
    currentStatus: payment.status,
    dueDate: payment.data_vencimento,
    paidAt: payment.data_pagamento,
  })
}

export function withEffectivePaymentStatus<
  T extends {
    status?: string | null
    data_vencimento?: string | null
    data_pagamento?: string | null
    mercadopago_status?: string | null
  },
>(payment: T): T & { effectiveStatus: LocalPaymentStatus } {
  return {
    ...payment,
    effectiveStatus: getEffectivePaymentStatus(payment),
  }
}

/**
 * Payment date to store. Set once: an already recorded date is kept, otherwise
 * the day Mercado Pago approved the payment (São Paulo time), falling back to
 * today.
 */
export function resolvePaidDate(input: {
  existingPaidAt?: string | null
  approvedAt?: string | null
  now?: Date
}) {
  if (input.existingPaidAt) {
    return input.existingPaidAt
  }

  return toSaoPauloDateString(input.approvedAt || input.now || new Date())
}

type CardFormData = Record<string, unknown>

/**
 * Only the fields the checkout legitimately supplies are forwarded to Mercado
 * Pago. Everything else in the client payload is dropped, so the browser cannot
 * set things like `capture: false`, `transaction_amount`, `notification_url`,
 * `external_reference` or `application_fee`.
 */
export function pickClientPaymentFields(formData: CardFormData | null | undefined) {
  const picked: { token?: string; installments?: number; issuer_id?: number; capture?: true } = {}

  if (typeof formData?.token === 'string' && formData.token.trim()) {
    picked.token = formData.token.trim()
    // Card payment: always capture immediately.
    picked.capture = true
  }

  const installments = Number(formData?.installments)
  if (Number.isInteger(installments) && installments >= 1 && installments <= 12) {
    picked.installments = installments
  }

  const issuerId = Number(formData?.issuer_id)
  if (formData?.issuer_id != null && formData.issuer_id !== '' && Number.isInteger(issuerId) && issuerId > 0) {
    picked.issuer_id = issuerId
  }

  return picked
}

export type WebhookDecision =
  | { action: 'apply'; adoptEventPaymentId: boolean }
  | { action: 'ignore'; reason: 'stale_attempt' }
  | { action: 'flag_duplicate'; reason: 'already_paid_by_other_attempt' }

/**
 * A local instalment can have several Mercado Pago attempts (a PIX that was
 * never paid, then a card payment, ...). Only the attempt the row currently
 * points to may change its state. The exception is another attempt being
 * approved: that is real money and must be recorded, or flagged when the
 * instalment was already paid.
 */
export function decideWebhookAction(input: {
  storedMercadoPagoId?: string | null
  eventMercadoPagoId?: string | number | null
  eventStatus?: string | null
  currentStatus?: string | null
  storedMercadoPagoStatus?: string | null
}): WebhookDecision {
  const stored = input.storedMercadoPagoId ? String(input.storedMercadoPagoId) : null
  const event = input.eventMercadoPagoId != null ? String(input.eventMercadoPagoId) : null

  // Instalment paid outside the processor (recorded by hand): no attempt was
  // ever approved, so nothing the processor reports may reopen it. If an
  // attempt is approved now, the student paid twice.
  if (
    input.currentStatus === 'pago' &&
    'storedMercadoPagoStatus' in input &&
    classifyMercadoPagoStatus(input.storedMercadoPagoStatus) !== 'approved'
  ) {
    return classifyMercadoPagoStatus(input.eventStatus) === 'approved'
      ? { action: 'flag_duplicate', reason: 'already_paid_by_other_attempt' }
      : { action: 'ignore', reason: 'stale_attempt' }
  }

  if (!stored || !event || stored === event) {
    return { action: 'apply', adoptEventPaymentId: !stored && Boolean(event) }
  }

  if (classifyMercadoPagoStatus(input.eventStatus) !== 'approved') {
    return { action: 'ignore', reason: 'stale_attempt' }
  }

  if (input.currentStatus === 'pago') {
    return { action: 'flag_duplicate', reason: 'already_paid_by_other_attempt' }
  }

  return { action: 'apply', adoptEventPaymentId: true }
}
