export type EmailSendResult = {
  data?: unknown
  error?: { message?: string | null; name?: string | null } | null
} | null | undefined

export class EmailDeliveryError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EmailDeliveryError'
  }
}

/**
 * The Resend SDK does not throw on failure: it resolves `{ data: null, error }`.
 * Callers used to `await` it inside a try/catch and then record the email as
 * sent (reminder_sent, ai_summary_sent, ...), so a failed delivery was stored as
 * a success forever. This turns a failed send into an exception.
 */
export async function deliverEmail<TPayload, TResult extends EmailSendResult>(
  send: (payload: TPayload) => Promise<TResult>,
  payload: TPayload
): Promise<TResult> {
  const result = await send(payload)

  if (result?.error) {
    throw new EmailDeliveryError(result.error.message || result.error.name || 'Falha ao enviar e-mail')
  }

  return result
}

/**
 * Without an API key nothing can be sent. In production that is a failure the
 * caller must see; in development and tests it is skipped quietly.
 */
export function assertEmailConfigured(input: { apiKey?: string | null; isProduction: boolean }) {
  const configured = Boolean(input.apiKey) && input.apiKey !== 're_123'

  if (!configured && input.isProduction) {
    throw new EmailDeliveryError('RESEND_API_KEY não configurada: e-mail não enviado')
  }

  return configured
}
