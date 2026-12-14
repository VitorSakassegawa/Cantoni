import assert from 'node:assert/strict'
import {
  classifyMercadoPagoStatus,
  decideWebhookAction,
  pickClientPaymentFields,
  resolveLocalPaymentStatus,
  resolvePaidDate,
  toSaoPauloDateString,
} from '../lib/payments.ts'
import { buildPendingPaymentUpdates, computeInstallmentDueDate } from '../lib/contract-payments.ts'
import {
  assertLessonIsOpen,
  isOpenLessonStatus,
  parseFutureLessonDate,
} from '../lib/lesson-reschedule.ts'
import { EmailDeliveryError, assertEmailConfigured, deliverEmail } from '../lib/email-delivery.ts'

// --- Payments: an authorized-but-not-captured card is not a paid instalment.
assert.equal(classifyMercadoPagoStatus('authorized'), 'pending')
assert.equal(classifyMercadoPagoStatus('approved'), 'approved')
assert.equal(
  resolveLocalPaymentStatus({
    mercadoPagoStatus: 'authorized',
    currentStatus: 'pendente',
    dueDate: '2999-01-10',
  }),
  'pendente'
)

// --- Payments: only whitelisted client fields reach Mercado Pago.
assert.deepEqual(
  pickClientPaymentFields({
    token: ' tok_123 ',
    installments: '3',
    issuer_id: '25',
    capture: false,
    transaction_amount: 1,
    notification_url: 'https://evil.example',
    external_reference: '999',
    application_fee: 50,
    payer: { email: 'x@y.z' },
  }),
  { token: 'tok_123', capture: true, installments: 3, issuer_id: 25 }
)
assert.deepEqual(pickClientPaymentFields({ payment_method_id: 'pix', capture: false }), {})
assert.deepEqual(pickClientPaymentFields({ installments: 99, issuer_id: 'abc' }), {})
assert.deepEqual(pickClientPaymentFields(undefined), {})

// --- Webhook: only the current attempt may change the instalment.
assert.deepEqual(
  decideWebhookAction({ storedMercadoPagoId: '111', eventMercadoPagoId: 111, eventStatus: 'approved' }),
  { action: 'apply', adoptEventPaymentId: false }
)
// Stale PIX expiring after the card payment went through: ignored.
assert.deepEqual(
  decideWebhookAction({
    storedMercadoPagoId: '222',
    eventMercadoPagoId: '111',
    eventStatus: 'cancelled',
    currentStatus: 'pago',
  }),
  { action: 'ignore', reason: 'stale_attempt' }
)
assert.equal(
  decideWebhookAction({
    storedMercadoPagoId: '222',
    eventMercadoPagoId: '111',
    eventStatus: 'rejected',
    currentStatus: 'pendente',
  }).action,
  'ignore'
)
// An older attempt that actually got paid is real money: record it.
assert.deepEqual(
  decideWebhookAction({
    storedMercadoPagoId: '222',
    eventMercadoPagoId: '111',
    eventStatus: 'approved',
    currentStatus: 'pendente',
  }),
  { action: 'apply', adoptEventPaymentId: true }
)
// ...unless the instalment was already paid: flag the duplicate.
assert.equal(
  decideWebhookAction({
    storedMercadoPagoId: '222',
    eventMercadoPagoId: '111',
    eventStatus: 'approved',
    currentStatus: 'pago',
  }).action,
  'flag_duplicate'
)
// Legacy rows without a stored id adopt the event's id.
assert.deepEqual(
  decideWebhookAction({ storedMercadoPagoId: null, eventMercadoPagoId: '111', eventStatus: 'pending' }),
  { action: 'apply', adoptEventPaymentId: true }
)

// --- Payment date: São Paulo calendar day, set once.
assert.equal(toSaoPauloDateString('2026-03-11T01:30:00.000Z'), '2026-03-10') // 22:30 BRT on the 10th
assert.equal(toSaoPauloDateString('2026-03-10T15:00:00.000Z'), '2026-03-10')
assert.equal(resolvePaidDate({ approvedAt: '2026-03-11T01:30:00.000Z' }), '2026-03-10')
assert.equal(
  resolvePaidDate({ existingPaidAt: '2026-03-05', approvedAt: '2026-03-11T01:30:00.000Z' }),
  '2026-03-05'
)
assert.equal(resolvePaidDate({ now: new Date('2026-07-01T02:00:00.000Z') }), '2026-06-30')

// --- Instalment due dates: one per month, even when the start day is 29-31.
assert.equal(computeInstallmentDueDate('2026-01-31', 1, 5), '2026-02-05')
assert.equal(computeInstallmentDueDate('2026-01-31', 2, 5), '2026-03-05')
assert.equal(computeInstallmentDueDate('2026-01-31', 1, 31), '2026-02-28')
assert.equal(computeInstallmentDueDate('2028-01-31', 1, 31), '2028-02-29')
assert.equal(computeInstallmentDueDate('2026-11-30', 2, 10), '2027-01-10')
assert.equal(computeInstallmentDueDate('2026-03-15', 0, 15), '2026-03-15')

const months = Array.from({ length: 12 }, (_, index) =>
  computeInstallmentDueDate('2026-01-31', index + 1, 10).slice(0, 7)
)
assert.equal(new Set(months).size, 12, 'each instalment falls in a different month')
assert.equal(months[0], '2026-02')
assert.equal(months[11], '2027-01')

assert.throws(() => computeInstallmentDueDate('31/01/2026', 1, 5), /Data de início inválida/)
assert.throws(() => computeInstallmentDueDate('2026-01-31', 1, 0), /Dia de vencimento inválido/)

const updates = buildPendingPaymentUpdates({
  dataInicio: '2026-01-31',
  diaVencimento: 31,
  formaPagamento: 'pix',
  unpaidPayments: [
    { id: 1, parcela_num: 1 },
    { id: 2, parcela_num: 2 },
    { id: 3, parcela_num: 3 },
  ],
  remainingAmount: 100,
})
assert.deepEqual(
  updates.map((update) => update.data_vencimento),
  ['2026-02-28', '2026-03-31', '2026-04-30']
)
assert.equal(
  updates.reduce((sum, update) => sum + Math.round(update.valor * 100), 0),
  10000
)

// --- Lessons: a finished lesson cannot be reopened; new dates must be future.
for (const status of ['agendada', 'confirmada', 'pendente_remarcacao', 'pendente_remarcacao_rejeitada']) {
  assert.equal(isOpenLessonStatus(status), true)
  assert.doesNotThrow(() => assertLessonIsOpen(status))
}
for (const status of ['dada', 'falta', 'cancelada', 'remarcada', '', null, undefined]) {
  assert.equal(isOpenLessonStatus(status), false)
  assert.throws(() => assertLessonIsOpen(status), /já foi encerrada/)
}

const now = new Date('2026-05-10T12:00:00.000Z')
assert.equal(
  parseFutureLessonDate('2026-05-11T12:00:00.000Z', now).toISOString(),
  '2026-05-11T12:00:00.000Z'
)
assert.throws(() => parseFutureLessonDate('2026-05-09T12:00:00.000Z', now), /no futuro/)
assert.throws(() => parseFutureLessonDate('not-a-date', now), /inválida/)
assert.throws(() => parseFutureLessonDate(undefined, now), /inválida/)

// --- Email: a Resend error is a failure, not a success.
const delivered = await deliverEmail(async (payload: { to: string }) => ({ data: { id: payload.to }, error: null }), {
  to: 'a@b.c',
})
assert.deepEqual(delivered, { data: { id: 'a@b.c' }, error: null })

await assert.rejects(
  () => deliverEmail(async () => ({ data: null, error: { message: 'rate limited' } }), {}),
  (error: unknown) => error instanceof EmailDeliveryError && /rate limited/.test(error.message)
)

assert.equal(assertEmailConfigured({ apiKey: 're_live_abc', isProduction: true }), true)
assert.equal(assertEmailConfigured({ apiKey: '', isProduction: false }), false)
assert.equal(assertEmailConfigured({ apiKey: 're_123', isProduction: false }), false)
assert.throws(() => assertEmailConfigured({ apiKey: undefined, isProduction: true }), EmailDeliveryError)

console.log('phase1-hardening tests passed')
