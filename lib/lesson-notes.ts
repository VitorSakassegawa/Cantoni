const TRANSCRIPT_HEADER = '## Transcript imported from Google Meet'

const SPEAKER_TURN = /^\s*([^:\n]{1,40}):\s*\S/
const MIN_SPEAKER_TURNS = 10
const MIN_TURNS_PER_SPEAKER = 3
const MAX_HANDWRITTEN_NOTES = 10_000

/**
 * A transcript pasted by hand has no import header. It is recognised by the same
 * few names opening most lines ("Ana: ...", "Teacher: ..."); a vocabulary list
 * ("word: translation") has a different label on every line. Text longer than
 * anyone types as notes counts too, whatever its format.
 */
export function looksLikePastedTranscript(text?: string | null) {
  const trimmed = text?.trim() || ''
  if (trimmed.length > MAX_HANDWRITTEN_NOTES) return true

  const lines = trimmed.split('\n').filter((line) => line.trim())
  const turns = new Map<string, number>()
  for (const line of lines) {
    const speaker = line.match(SPEAKER_TURN)?.[1].trim().toLowerCase()
    if (speaker) turns.set(speaker, (turns.get(speaker) || 0) + 1)
  }

  const spoken = [...turns.values()]
    .filter((count) => count >= MIN_TURNS_PER_SPEAKER)
    .reduce((total, count) => total + count, 0)
  return spoken >= MIN_SPEAKER_TURNS && spoken >= lines.length / 2
}

/** What the student may read: the teacher's own notes, never a transcript. */
export function extractVisibleLessonNotes(notes?: string | null) {
  const trimmedNotes = notes?.trim() || ''
  if (!trimmedNotes) {
    return null
  }

  if (!trimmedNotes.includes(TRANSCRIPT_HEADER)) {
    return looksLikePastedTranscript(trimmedNotes) ? null : trimmedNotes
  }

  const [manualNotes] = trimmedNotes.split(TRANSCRIPT_HEADER)
  const cleanedManualNotes = manualNotes.trim().replace(/\n+---\n*$/g, '').trim()
  return looksLikePastedTranscript(cleanedManualNotes) ? null : cleanedManualNotes || null
}

export function hasImportedTranscript(notes?: string | null) {
  return (notes || '').includes(TRANSCRIPT_HEADER)
}

/** True when part of the notes is a transcript, imported or pasted. */
export function hasTranscript(notes?: string | null) {
  return hasImportedTranscript(notes) || looksLikePastedTranscript(notes)
}
