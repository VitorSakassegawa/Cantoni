import assert from 'node:assert/strict'
import crypto from 'node:crypto'

process.env.CPF_ENCRYPTION_KEY = 'a'.repeat(40)

const {
  PLACEMENT_TOKEN_TTL_MS,
  decryptPlacementKey,
  encryptPlacementKey,
  hashPlacementText,
  hashPlacementToken,
  verifyPlacementKey,
} = await import('../lib/placement-token.ts')
const { STUDENT_TOKEN, pseudonymizeStudent, restoreStudent } = await import('../lib/pseudonymize.ts')
const { isTrustedPainelAudioSrc } = await import('../lib/painel-types.ts')
const { DATA_PROCESSORS, getDataProtectionClause } = await import('../lib/legal.ts')
const { decryptCpf, encryptCpf } = await import('../lib/cpf-security.ts')

// --- Placement tokens are bound to a user and expire.
const issuedAt = 1_800_000_000_000
const token = encryptPlacementKey({
  module: 'listening',
  level: 'B1',
  key: [{ id: 1, correctAnswer: 2 }],
  issuedAt,
  sub: 'user-a',
  textHash: hashPlacementText('  Hello there.  '),
})

assert.equal(verifyPlacementKey(token, { userId: 'user-a', now: issuedAt + 1000 })?.module, 'listening')
assert.equal(verifyPlacementKey(token, { userId: 'user-b', now: issuedAt + 1000 }), null, 'another user')
assert.equal(verifyPlacementKey(token, { userId: '', now: issuedAt + 1000 }), null)
assert.equal(
  verifyPlacementKey(token, { userId: 'user-a', now: issuedAt + PLACEMENT_TOKEN_TTL_MS + 1 }),
  null,
  'expired'
)
assert.equal(verifyPlacementKey(token, { userId: 'user-a', now: issuedAt - 10 * 60_000 }), null, 'from the future')
assert.equal(verifyPlacementKey('garbage', { userId: 'user-a' }), null)

// Tokens issued before binding carry no user and are refused.
const legacy = encryptPlacementKey({ module: 'grammar', level: 'A1', key: [{ id: 1, correctAnswer: 0 }], issuedAt })
assert.ok(decryptPlacementKey(legacy))
assert.equal(verifyPlacementKey(legacy, { userId: 'user-a', now: issuedAt + 1000 }), null)

// Audio is only synthesized for the script the server generated.
const payload = verifyPlacementKey(token, { userId: 'user-a', now: issuedAt + 1000 })
assert.equal(payload?.textHash, hashPlacementText('Hello there.'))
assert.notEqual(payload?.textHash, hashPlacementText('Any other text a student types'))
assert.equal(hashPlacementText('   '), null)

assert.equal(hashPlacementToken(token), hashPlacementToken(token))
assert.notEqual(hashPlacementToken(token), hashPlacementToken(legacy))
assert.equal(hashPlacementToken(token).length, 64)

// A dedicated secret changes the key: old tokens stop decrypting.
process.env.PLACEMENT_TOKEN_SECRET = 'p'.repeat(40)
assert.equal(decryptPlacementKey(token), null)
delete process.env.PLACEMENT_TOKEN_SECRET
assert.ok(decryptPlacementKey(token))

// --- The student's name stays out of AI prompts and comes back afterwards.
const transcript = 'Teacher: Hi Mariana! How was your week?\nMARIANA SOUZA: It was good. mariana souza said hello.'
const masked = pseudonymizeStudent(transcript, 'Mariana Souza')
assert.ok(!/mariana/i.test(masked), masked)
assert.ok(!/souza/i.test(masked), masked)
assert.equal(masked.split(STUDENT_TOKEN).length - 1, 3)
assert.equal(pseudonymizeStudent('Marianas trench and Ana', 'Ana Lima'), `Marianas trench and ${STUDENT_TOKEN}`)

// A first name that is an English word is left alone unless the full name appears.
assert.equal(pseudonymizeStudent('I will go. Will Smith is here.', 'Will Smith'), `I will go. ${STUDENT_TOKEN} is here.`)
assert.equal(pseudonymizeStudent('No name here', ''), 'No name here')
assert.equal(pseudonymizeStudent('Hi José!', 'José da Silva'), `Hi ${STUDENT_TOKEN}!`)

assert.equal(restoreStudent(`Resumo da Aula – ${STUDENT_TOKEN}`, 'Mariana Souza'), 'Resumo da Aula – Mariana')
assert.deepEqual(
  JSON.parse(restoreStudent(`{"t":"${STUDENT_TOKEN} did well"}`, 'Ana "Nina" Lima', { asJson: true })),
  { t: 'Ana did well' }
)
assert.deepEqual(
  JSON.parse(restoreStudent(`{"t":"${STUDENT_TOKEN}"}`, 'D"Avila', { asJson: true })),
  { t: 'D"Avila' }
)

// --- Classroom panel only plays audio from the project's own storage.
const supabaseUrl = 'https://abc.supabase.co'
assert.equal(
  isTrustedPainelAudioSrc('https://abc.supabase.co/storage/v1/object/public/placement-audio/x.wav', supabaseUrl),
  true
)
assert.equal(isTrustedPainelAudioSrc('data:audio/wav;base64,AAAA', supabaseUrl), true)
assert.equal(isTrustedPainelAudioSrc('https://evil.example/a.mp3', supabaseUrl), false)
assert.equal(
  isTrustedPainelAudioSrc('https://abc.supabase.co.evil.example/storage/v1/object/public/placement-audio/x.wav', supabaseUrl),
  false
)
assert.equal(
  isTrustedPainelAudioSrc('https://abc.supabase.co/storage/v1/object/public/other-bucket/x.wav', supabaseUrl),
  false
)
assert.equal(isTrustedPainelAudioSrc('http://abc.supabase.co/storage/v1/object/public/placement-audio/x.wav', supabaseUrl), false)
assert.equal(isTrustedPainelAudioSrc('javascript:alert(1)', supabaseUrl), false)
assert.equal(isTrustedPainelAudioSrc(null, supabaseUrl), false)
assert.equal(isTrustedPainelAudioSrc('https://abc.supabase.co/x', undefined), false)

// --- The contract clause names every processor and no longer denies sharing.
const clause = getDataProtectionClause()
for (const processor of DATA_PROCESSORS) {
  assert.ok(clause.includes(processor.name), `clause mentions ${processor.name}`)
}
assert.ok(/transferência internacional/.test(clause))
assert.ok(/inteligência artificial/.test(clause))
assert.ok(!/não serão compartilhados com terceiros/.test(clause))

// --- CPF key rotation: values under the previous key stay readable.
// The current key is 'a'.repeat(40). Build a value encrypted under another
// secret, as if it had been written before a rotation.
const previousSecret = 'b'.repeat(40)
const previousKey = crypto.createHash('sha256').update(previousSecret).digest()
const iv = crypto.randomBytes(12)
const cipher = crypto.createCipheriv('aes-256-gcm', previousKey, iv)
const encrypted = Buffer.concat([cipher.update('52998224725', 'utf8'), cipher.final()])
const underPreviousKey = Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64')

assert.throws(() => decryptCpf(underPreviousKey), 'unreadable without the previous key')
process.env.CPF_ENCRYPTION_KEY_PREVIOUS = previousSecret
assert.equal(decryptCpf(underPreviousKey), '529.982.247-25')
assert.equal(decryptCpf(encryptCpf('529.982.247-25')), '529.982.247-25', 'current key still works')
delete process.env.CPF_ENCRYPTION_KEY_PREVIOUS

console.log('phase3-compliance tests passed')
