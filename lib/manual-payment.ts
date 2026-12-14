import { parseDateOnly, todayInSaoPaulo } from './dates.ts'

/** Methods the professor can record by hand (must match the `forma` CHECK). */
export const MANUAL_PAYMENT_METHODS = ['dinheiro', 'pix', 'boleto', 'cartao'] as const
export type ManualPaymentMethod = (typeof MANUAL_PAYMENT_METHODS)[number]

export const MANUAL_PAYMENT_METHOD_LABELS: Record<ManualPaymentMethod, string> = {
  dinheiro: 'Dinheiro',
  pix: 'PIX direto (fora do portal)',
  boleto: 'Boleto',
  cartao: 'Cartão (maquininha)',
}

type PaymentSnapshot = {
  status?: string | null
  valor?: number | string | null
  mercadopago_status?: string | null
}

/**
 * Validates recording a payment received outside Mercado Pago and returns the
 * values to store. Throws a user-facing message when it is not allowed.
 */
export function resolveManualPayment(input: {
  payment: PaymentSnapshot
  method: unknown
  paidAt?: unknown
  now?: Date
}) {
  const today = todayInSaoPaulo(input.now)

  if (input.payment.status === 'pago') {
    throw new Error('Esta parcela já está paga.')
  }

  if (!(Number(input.payment.valor ?? 0) > 0)) {
    throw new Error('Parcela sem valor a receber.')
  }

  if (!MANUAL_PAYMENT_METHODS.includes(input.method as ManualPaymentMethod)) {
    throw new Error('Forma de pagamento inválida.')
  }

  const paidAt = typeof input.paidAt === 'string' && input.paidAt.trim() ? input.paidAt.trim() : today
  if (!parseDateOnly(paidAt) || paidAt.length !== 10) {
    throw new Error('Data de pagamento inválida.')
  }

  if (paidAt > today) {
    throw new Error('A data de pagamento não pode ser futura.')
  }

  return { paidAt, method: input.method as ManualPaymentMethod }
}

/**
 * Only a payment recorded by hand can be reopened. One approved by Mercado
 * Pago reflects money actually received through the processor.
 */
export function canReopenPayment(payment: PaymentSnapshot) {
  return payment.status === 'pago' && payment.mercadopago_status !== 'approved'
}
