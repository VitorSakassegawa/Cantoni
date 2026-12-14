import crypto from 'node:crypto'

// Token opaco e assinado (AES-256-GCM) que carrega o GABARITO do módulo de
// nivelamento. O cliente recebe o token mas NÃO consegue lê-lo (encriptado) nem
// forjá-lo (auth tag). Apenas o servidor decripta para corrigir. Isso fecha duas
// brechas: (1) o gabarito não vai mais legível para o browser; (2) a correção
// passa a ser feita no servidor, não confiando no flag `correct` do cliente.

const ALGO = 'aes-256-gcm'

export type PlacementKeyEntry = { id: number; correctAnswer: number }

export type PlacementKeyPayload = {
  module: string
  level: string
  key: PlacementKeyEntry[]
  issuedAt: number
  /** User the module was generated for. A token is useless to anyone else. */
  sub?: string
  /** SHA-256 of the module's reading/listening script, when it has one. */
  textHash?: string | null
}

/** A placement module must be answered within this window. */
export const PLACEMENT_TOKEN_TTL_MS = 3 * 60 * 60 * 1000

export function hashPlacementText(text: string | null | undefined) {
  const trimmed = (text || '').trim()
  return trimmed ? crypto.createHash('sha256').update(trimmed).digest('hex') : null
}

/** Stable identifier of a token, safe to store (does not reveal the answer key). */
export function hashPlacementToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex')
}

function getPlacementKey() {
  // A dedicated secret keeps placement tokens independent from the key that
  // protects CPFs. Without it, a domain-separated key is derived from the CPF
  // secret (previous behaviour).
  const dedicated = process.env.PLACEMENT_TOKEN_SECRET?.trim()
  if (dedicated && dedicated.length >= 32) {
    return crypto.createHash('sha256').update(`placement-v2:${dedicated}`).digest()
  }

  const secret = process.env.CPF_ENCRYPTION_KEY
  if (!secret || secret.length < 32) {
    throw new Error('PLACEMENT_TOKEN_SECRET ou CPF_ENCRYPTION_KEY (>= 32 chars) é obrigatória para tokens de nivelamento')
  }
  return crypto.createHash('sha256').update(`placement-v1:${secret}`).digest()
}

export function encryptPlacementKey(payload: PlacementKeyPayload): string {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv(ALGO, getPlacementKey(), iv)
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  return Buffer.concat([iv, authTag, encrypted]).toString('base64url')
}

export function decryptPlacementKey(token: string | null | undefined): PlacementKeyPayload | null {
  if (!token || typeof token !== 'string') return null
  try {
    const payload = Buffer.from(token, 'base64url')
    if (payload.length <= 28) return null
    const iv = payload.subarray(0, 12)
    const authTag = payload.subarray(12, 28)
    const encrypted = payload.subarray(28)
    const decipher = crypto.createDecipheriv(ALGO, getPlacementKey(), iv)
    decipher.setAuthTag(authTag)
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8')
    const parsed = JSON.parse(decrypted) as PlacementKeyPayload
    if (!parsed || !Array.isArray(parsed.key)) return null
    return parsed
  } catch {
    return null
  }
}

/**
 * Decrypts a token and checks that it was issued to this user and has not
 * expired. Returns null for anything else, including tokens issued before
 * tokens were bound to a user.
 */
export function verifyPlacementKey(
  token: string | null | undefined,
  input: { userId: string; now?: number }
): PlacementKeyPayload | null {
  const payload = decryptPlacementKey(token)
  if (!payload || !input.userId || payload.sub !== input.userId) return null

  const now = input.now ?? Date.now()
  const issuedAt = Number(payload.issuedAt)
  if (!Number.isFinite(issuedAt) || issuedAt > now + 60_000 || now - issuedAt > PLACEMENT_TOKEN_TTL_MS) {
    return null
  }

  return payload
}
