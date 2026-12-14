/**
 * Keeps the student's name out of prompts sent to the AI provider.
 *
 * The name is replaced by a neutral token before the request and put back in
 * the response. The provider still receives the lesson content, but not who
 * the lesson was with.
 */
export const STUDENT_TOKEN = '[[STUDENT]]'

// First names that are also everyday English words: replacing them would
// corrupt the transcript ("I will go" -> "I [[STUDENT]] go").
const AMBIGUOUS_FIRST_NAMES = new Set([
  'will', 'may', 'rose', 'mark', 'grace', 'hope', 'joy', 'faith', 'bill', 'art', 'rich', 'summer',
  'april', 'june', 'august', 'dawn', 'sunny', 'victor', 'angel', 'iris', 'ivy', 'holly', 'jack',
  'bob', 'pat', 'sue', 'ray', 'guy', 'dom', 'sol', 'mar', 'luz', 'flor', 'cruz',
])

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function nameParts(fullName: string | null | undefined) {
  const full = (fullName || '').trim().replace(/\s+/g, ' ')
  const first = full.split(' ')[0] || ''
  return { full, first }
}

export function pseudonymizeStudent(text: string, fullName: string | null | undefined) {
  const { full, first } = nameParts(fullName)
  if (!text || full.length < 2) {
    return text
  }

  // Full name: any casing, flexible whitespace.
  const fullPattern = new RegExp(
    `(?<![\\p{L}\\p{N}])${full.split(' ').map(escapeRegExp).join('\\s+')}(?![\\p{L}\\p{N}])`,
    'giu'
  )
  let result = text.replace(fullPattern, STUDENT_TOKEN)

  // First name alone: only when capitalised as a name and unambiguous.
  if (first.length >= 3 && !AMBIGUOUS_FIRST_NAMES.has(first.toLowerCase())) {
    const capitalised = first[0].toUpperCase() + first.slice(1)
    const variants = Array.from(new Set([first, capitalised, first.toUpperCase()])).map(escapeRegExp).join('|')
    const firstPattern = new RegExp(`(?<![\\p{L}\\p{N}\\[])(?:${variants})(?![\\p{L}\\p{N}])`, 'gu')
    result = result.replace(firstPattern, STUDENT_TOKEN)
  }

  return result
}

/** Puts the name back. `asJson` escapes it for insertion into raw JSON text. */
export function restoreStudent(text: string, fullName: string | null | undefined, options?: { asJson?: boolean }) {
  const { full, first } = nameParts(fullName)
  if (!text) {
    return text
  }

  const display = first || full || 'Student'
  const replacement = options?.asJson ? JSON.stringify(display).slice(1, -1) : display
  return text.split(STUDENT_TOKEN).join(replacement)
}
