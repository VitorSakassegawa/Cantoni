/**
 * Decides what an edit to an existing contract is allowed to change.
 *
 * The edit form always sends a freshly calculated `valor` (today's price list
 * minus the manual discount). Accepting it blindly meant that changing only the
 * book or the status overwrote the agreed value: credit already applied to the
 * contract disappeared and a later price increase was applied retroactively.
 *
 * Rule: the stored value only changes when something that drives the price
 * changed. Instalments are only rewritten when something that affects them
 * changed.
 */
type ContractEditSnapshot = {
  planoId: number | null
  dataInicio: string | null
  dataFim: string | null
  tipoContrato: string | null
  diasDaSemana: number[] | null
  descontoValor: number
  descontoPercentual: number
  valor: number
  diaVencimento: number
  formaPagamento: string | null
}

function sameNumber(a: number, b: number) {
  return Math.abs(Number(a || 0) - Number(b || 0)) < 0.005
}

function sameWeekdays(a: number[] | null, b: number[] | null) {
  const left = [...(a || [])].map(Number).sort((x, y) => x - y)
  const right = [...(b || [])].map(Number).sort((x, y) => x - y)
  return left.length === right.length && left.every((value, index) => value === right[index])
}

export function resolveContractEdit(input: {
  existing: ContractEditSnapshot
  requested: ContractEditSnapshot
  hasPaidPayments: boolean
}) {
  const { existing, requested, hasPaidPayments } = input

  const pricingInputsChanged =
    Number(existing.planoId || 0) !== Number(requested.planoId || 0) ||
    existing.dataInicio !== requested.dataInicio ||
    existing.dataFim !== requested.dataFim ||
    (existing.tipoContrato || null) !== (requested.tipoContrato || null) ||
    !sameWeekdays(existing.diasDaSemana, requested.diasDaSemana) ||
    !sameNumber(existing.descontoValor, requested.descontoValor) ||
    !sameNumber(existing.descontoPercentual, requested.descontoPercentual)

  const valor = pricingInputsChanged ? requested.valor : existing.valor

  const installmentInputsChanged =
    !sameNumber(existing.valor, valor) ||
    Number(existing.diaVencimento) !== Number(requested.diaVencimento) ||
    (existing.formaPagamento || null) !== (requested.formaPagamento || null) ||
    existing.dataInicio !== requested.dataInicio

  const isFinancialChange = installmentInputsChanged || existing.dataFim !== requested.dataFim

  return {
    valor,
    pricingInputsChanged,
    isFinancialChange,
    /** A discount needs a written reason only when the price is being (re)defined. */
    requiresOverrideReason: pricingInputsChanged && requested.descontoValor > 0.005,
    /** Paid instalments freeze the financial terms: use renegotiation instead. */
    blockedByPaidPayments: hasPaidPayments && isFinancialChange,
    shouldRewriteInstallments: !hasPaidPayments && installmentInputsChanged,
  }
}
