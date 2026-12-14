import assert from 'node:assert/strict'
import {
  formatSaoPauloDate,
  formatSaoPauloDateTime,
  getContractPeriod,
  isDueDatePast,
  parseDateOnly,
  saoPauloDayRange,
  saoPauloMonthEnd,
  saoPauloMonthStart,
  todayInSaoPaulo,
} from '../lib/dates.ts'
import { decideWebhookAction, resolveLocalPaymentStatus } from '../lib/payments.ts'
import { dropZeroValueInstallments, hasOverdueExpectedPayments } from '../lib/contract-payments.ts'
import { resolveContractEdit } from '../lib/contract-edit.ts'
import { canReopenPayment, resolveManualPayment } from '../lib/manual-payment.ts'
import { getStreakSummary } from '../lib/streak-utils.ts'

// 2026-03-11 01:30 UTC is still 22:30 of the 10th in São Paulo.
const lateEvening = new Date('2026-03-11T01:30:00.000Z')
const nextMorning = new Date('2026-03-11T12:00:00.000Z')

// --- "Today" and month boundaries follow São Paulo, not UTC.
assert.equal(todayInSaoPaulo(lateEvening), '2026-03-10')
assert.equal(todayInSaoPaulo(nextMorning), '2026-03-11')
assert.equal(saoPauloMonthStart(new Date('2026-04-01T02:00:00.000Z')), '2026-03-01')
assert.equal(saoPauloMonthEnd(new Date('2026-04-01T02:00:00.000Z')), '2026-03-31')
assert.equal(saoPauloMonthEnd(new Date('2028-02-10T15:00:00.000Z')), '2028-02-29')
// A lesson at 21:30 on Jan 31 (São Paulo) belongs to January.
assert.equal(saoPauloMonthStart('2026-02-01T00:30:00.000Z'), '2026-01-01')

assert.deepEqual(parseDateOnly('2026-02-28'), { year: 2026, month: 2, day: 28 })
assert.equal(parseDateOnly('2026-02-30'), null)
assert.equal(parseDateOnly('28/02/2026'), null)
assert.equal(parseDateOnly(null), null)

// --- A payment is overdue only from the day after its due date.
assert.equal(isDueDatePast('2026-03-10', lateEvening), false)
assert.equal(isDueDatePast('2026-03-10', nextMorning), true)
assert.equal(isDueDatePast('2026-03-11', nextMorning), false)
assert.equal(isDueDatePast(null, nextMorning), false)
assert.equal(
  resolveLocalPaymentStatus({ currentStatus: 'pendente', dueDate: '2026-03-10', now: lateEvening }),
  'pendente'
)
assert.equal(
  resolveLocalPaymentStatus({ currentStatus: 'pendente', dueDate: '2026-03-10', now: nextMorning }),
  'atrasado'
)

// --- Day ranges for queries on timestamptz columns.
assert.deepEqual(saoPauloDayRange('2026-07-01', '2026-07-15'), {
  start: '2026-07-01T00:00:00.000-03:00',
  end: '2026-07-15T23:59:59.999-03:00',
})
assert.equal(new Date(saoPauloDayRange('2026-07-01').start).toISOString(), '2026-07-01T03:00:00.000Z')
assert.throws(() => saoPauloDayRange('2026-13-01'), /Data inválida/)

// --- Contract period is read from the calendar date, not from a UTC instant.
assert.deepEqual(getContractPeriod('2026-01-01'), { semestre: 'jan-jun', ano: 2026 })
assert.deepEqual(getContractPeriod('2026-07-01'), { semestre: 'jul-dez', ano: 2026 })
assert.deepEqual(getContractPeriod('2026-06-30'), { semestre: 'jan-jun', ano: 2026 })
assert.throws(() => getContractPeriod(''), /inválida/)

// --- Emails show São Paulo time: a 19:00 lesson is not printed as 22:00.
assert.equal(formatSaoPauloDate('2026-03-11T01:30:00.000Z'), '10/03/2026')
assert.match(formatSaoPauloDateTime('2026-03-10T22:00:00.000Z'), /10\/03\/2026.*19:00/)

assert.match(
  getStreakSummary({ streakCount: 3, bestStreak: 5, lastActivityDate: todayInSaoPaulo() }).headline,
  /já contou/
)

// --- Financial alert: only instalments already past due count.
const cycleOne = [{ parcela_num: 1, status: 'pendente', valor: 300, data_vencimento: '2026-04-10' }]
assert.equal(hasOverdueExpectedPayments(cycleOne, 1, new Date('2026-03-27T15:00:00.000Z')), false)
assert.equal(hasOverdueExpectedPayments(cycleOne, 1, new Date('2026-04-11T15:00:00.000Z')), true)
assert.equal(
  hasOverdueExpectedPayments(
    [{ parcela_num: 2, status: 'atrasado', valor: 300, data_vencimento: '2026-01-10' }],
    1,
    nextMorning
  ),
  false,
  'instalments of later cycles are not expected yet'
)
assert.equal(
  hasOverdueExpectedPayments(
    [{ parcela_num: 1, status: 'pago', valor: 300, data_vencimento: '2026-01-10' }],
    1,
    nextMorning
  ),
  false
)
assert.equal(
  hasOverdueExpectedPayments(
    [{ parcela_num: 1, status: 'atrasado', valor: 0, data_vencimento: '2026-01-10' }],
    1,
    nextMorning
  ),
  false,
  'zero-value instalments are never a debt'
)

assert.deepEqual(dropZeroValueInstallments([{ valor: 0 }, { valor: 120.5 }, { valor: 0 }]), [{ valor: 120.5 }])
assert.deepEqual(dropZeroValueInstallments([{ valor: 0 }]), [])

// --- Editing a contract keeps the agreed value unless pricing changed.
const stored = {
  planoId: 2,
  dataInicio: '2026-02-01',
  dataFim: '2026-06-30',
  tipoContrato: 'semestral',
  diasDaSemana: [1, 3],
  descontoValor: 100,
  descontoPercentual: 0,
  valor: 1500, // already net of R$ 500 of credit
  diaVencimento: 10,
  formaPagamento: 'pix',
}

// Only the book/status changed; the form recomputed the value at today's price.
const cosmetic = resolveContractEdit({
  existing: stored,
  requested: { ...stored, diasDaSemana: [3, 1], valor: 2100 },
  hasPaidPayments: false,
})
assert.equal(cosmetic.valor, 1500)
assert.equal(cosmetic.pricingInputsChanged, false)
assert.equal(cosmetic.requiresOverrideReason, false, 'no justification needed for a status change')
assert.equal(cosmetic.shouldRewriteInstallments, false)
assert.equal(cosmetic.blockedByPaidPayments, false)

const cosmeticWithPaid = resolveContractEdit({
  existing: stored,
  requested: { ...stored, valor: 2100 },
  hasPaidPayments: true,
})
assert.equal(cosmeticWithPaid.blockedByPaidPayments, false)

const dueDayOnly = resolveContractEdit({
  existing: stored,
  requested: { ...stored, diaVencimento: 20, valor: 2100 },
  hasPaidPayments: false,
})
assert.equal(dueDayOnly.valor, 1500)
assert.equal(dueDayOnly.shouldRewriteInstallments, true)

const repriced = resolveContractEdit({
  existing: stored,
  requested: { ...stored, planoId: 1, valor: 900 },
  hasPaidPayments: false,
})
assert.equal(repriced.valor, 900)
assert.equal(repriced.requiresOverrideReason, true)
assert.equal(repriced.shouldRewriteInstallments, true)

const repricedWithPaid = resolveContractEdit({
  existing: stored,
  requested: { ...stored, planoId: 1, valor: 900 },
  hasPaidPayments: true,
})
assert.equal(repricedWithPaid.blockedByPaidPayments, true)
assert.equal(repricedWithPaid.shouldRewriteInstallments, false)

// --- Manual payments (cash, boleto, direct PIX).
assert.deepEqual(
  resolveManualPayment({
    payment: { status: 'atrasado', valor: 300 },
    method: 'dinheiro',
    paidAt: '2026-03-09',
    now: nextMorning,
  }),
  { paidAt: '2026-03-09', method: 'dinheiro' }
)
assert.equal(
  resolveManualPayment({ payment: { status: 'pendente', valor: '300.00' }, method: 'boleto', now: lateEvening })
    .paidAt,
  '2026-03-10',
  'defaults to today in São Paulo'
)
assert.throws(
  () => resolveManualPayment({ payment: { status: 'pago', valor: 300 }, method: 'dinheiro', now: nextMorning }),
  /já está paga/
)
assert.throws(
  () => resolveManualPayment({ payment: { status: 'pendente', valor: 0 }, method: 'dinheiro', now: nextMorning }),
  /sem valor/
)
assert.throws(
  () => resolveManualPayment({ payment: { status: 'pendente', valor: 300 }, method: 'bitcoin', now: nextMorning }),
  /Forma de pagamento inválida/
)
assert.throws(
  () =>
    resolveManualPayment({
      payment: { status: 'pendente', valor: 300 },
      method: 'pix',
      paidAt: '2026-03-12',
      now: nextMorning,
    }),
  /futura/
)
assert.throws(
  () =>
    resolveManualPayment({
      payment: { status: 'pendente', valor: 300 },
      method: 'pix',
      paidAt: '2026-02-31',
      now: nextMorning,
    }),
  /inválida/
)

assert.equal(canReopenPayment({ status: 'pago', mercadopago_status: null }), true)
assert.equal(canReopenPayment({ status: 'pago', mercadopago_status: 'cancelled' }), true)
assert.equal(canReopenPayment({ status: 'pago', mercadopago_status: 'approved' }), false)
assert.equal(canReopenPayment({ status: 'pendente', mercadopago_status: null }), false)

// A manual payment survives a failed or expired processor attempt...
assert.equal(
  resolveLocalPaymentStatus({ mercadoPagoStatus: 'cancelled', currentStatus: 'pago', dueDate: '2026-01-10' }),
  'pago'
)
assert.equal(
  resolveLocalPaymentStatus({ mercadoPagoStatus: 'rejected', currentStatus: 'pago', dueDate: '2026-01-10' }),
  'pago'
)
// ...but a refund of a processor payment still reopens the instalment.
assert.notEqual(
  resolveLocalPaymentStatus({ mercadoPagoStatus: 'refunded', currentStatus: 'pago', dueDate: '2026-01-10' }),
  'pago'
)

// The PIX generated before the cash payment expires: nothing changes.
assert.deepEqual(
  decideWebhookAction({
    storedMercadoPagoId: '111',
    eventMercadoPagoId: '111',
    eventStatus: 'cancelled',
    currentStatus: 'pago',
    storedMercadoPagoStatus: 'pending',
  }),
  { action: 'ignore', reason: 'stale_attempt' }
)
// The student also pays that PIX: paid twice, flagged for the professor.
assert.equal(
  decideWebhookAction({
    storedMercadoPagoId: '111',
    eventMercadoPagoId: '111',
    eventStatus: 'approved',
    currentStatus: 'pago',
    storedMercadoPagoStatus: 'pending',
  }).action,
  'flag_duplicate'
)
// A refund of a payment the processor approved is still applied.
assert.deepEqual(
  decideWebhookAction({
    storedMercadoPagoId: '111',
    eventMercadoPagoId: '111',
    eventStatus: 'refunded',
    currentStatus: 'pago',
    storedMercadoPagoStatus: 'approved',
  }),
  { action: 'apply', adoptEventPaymentId: false }
)

console.log('phase2-reliability tests passed')
