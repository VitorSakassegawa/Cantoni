import crypto from 'node:crypto'
import { getEnv } from './env.ts'

type MaybeCpfRow = {
  cpf?: string | null
  cpf_encrypted?: string | null
  cpf_last4?: string | null
}

function deriveKey(secret: string) {
  return crypto.createHash('sha256').update(secret).digest()
}

function getCpfEncryptionKey() {
  const key = getEnv({ allowPartial: false }).CPF_ENCRYPTION_KEY
  if (!key) {
    throw new Error('CPF_ENCRYPTION_KEY is required to access CPF data')
  }

  return deriveKey(key)
}

/**
 * Key rotation: set the new secret in CPF_ENCRYPTION_KEY and move the old one
 * to CPF_ENCRYPTION_KEY_PREVIOUS. Values written with the old key stay
 * readable and are re-encrypted with the new key the next time they are saved.
 * Remove the previous key once nothing is left under it.
 */
function getPreviousCpfEncryptionKey() {
  const previous = process.env.CPF_ENCRYPTION_KEY_PREVIOUS?.trim()
  return previous && previous.length >= 32 ? deriveKey(previous) : null
}

function decryptWithKey(ciphertext: string, key: Buffer) {
  const payload = Buffer.from(ciphertext, 'base64')
  const iv = payload.subarray(0, 12)
  const authTag = payload.subarray(12, 28)
  const encrypted = payload.subarray(28)
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(authTag)

  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8')
}

export function normalizeCpf(value: string | null | undefined) {
  const digits = (value || '').replace(/\D/g, '')
  return digits.length === 11 ? digits : null
}

export function formatCpf(value: string | null | undefined) {
  const digits = normalizeCpf(value)
  if (!digits) {
    return null
  }

  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
}

export function getCpfLast4(value: string | null | undefined) {
  const digits = normalizeCpf(value)
  return digits ? digits.slice(-4) : null
}

export function encryptCpf(value: string) {
  const normalizedCpf = normalizeCpf(value)
  if (!normalizedCpf) {
    throw new Error('Invalid CPF')
  }

  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', getCpfEncryptionKey(), iv)
  const encrypted = Buffer.concat([cipher.update(normalizedCpf, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()

  return Buffer.concat([iv, authTag, encrypted]).toString('base64')
}

export function decryptCpf(ciphertext: string | null | undefined) {
  if (!ciphertext) {
    return null
  }

  let decrypted: string
  try {
    decrypted = decryptWithKey(ciphertext, getCpfEncryptionKey())
  } catch (error) {
    const previousKey = getPreviousCpfEncryptionKey()
    if (!previousKey) {
      throw error
    }
    decrypted = decryptWithKey(ciphertext, previousKey)
  }

  return formatCpf(decrypted)
}

export function resolveCpf(row: MaybeCpfRow | null | undefined) {
  if (!row) {
    return null
  }

  if (row.cpf_encrypted) {
    return decryptCpf(row.cpf_encrypted)
  }

  return formatCpf(row.cpf)
}

export function buildEncryptedCpfColumns(value: string | null | undefined) {
  const formattedCpf = formatCpf(value)

  if (!formattedCpf) {
    return {
      cpf: null,
      cpf_encrypted: null,
      cpf_last4: null,
    }
  }

  return {
    cpf: null,
    cpf_encrypted: encryptCpf(formattedCpf),
    cpf_last4: getCpfLast4(formattedCpf),
  }
}
