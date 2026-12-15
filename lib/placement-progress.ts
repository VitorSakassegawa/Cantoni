import type {
  PlacementLevel,
  PlacementModule,
  PlacementModuleSubmission,
  PlacementQuestionSet,
  PlacementSelection,
} from './dashboard-types.ts'

/**
 * In-progress placement test, kept in the browser so a reload, a closed tab or
 * a dropped connection does not throw the answers away.
 *
 * Nothing here is trusted by the server: the answer key travels only inside the
 * encrypted `keyToken`, and grading happens server-side from that token.
 */
export type PlacementProgress = {
  version: 1
  savedAt: number
  currentLevel: PlacementLevel
  module: PlacementModule
  moduleData: PlacementQuestionSet
  questionIndex: number
  selections: PlacementSelection[]
  submissions: PlacementModuleSubmission[]
  playCount: number
}

// The server rejects answer tokens after 3h; stop offering a resume a little
// earlier so the student is not sent back into a test that can no longer be graded.
export const PLACEMENT_PROGRESS_MAX_AGE_MS = 2.5 * 60 * 60 * 1000

const LEVELS: PlacementLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1']
const MODULES: PlacementModule[] = ['grammar', 'reading', 'listening']

export function placementProgressKey(userId: string) {
  return `cantoni:placement-progress:${userId}`
}

/** Parses and validates a stored value; returns null for anything stale or malformed. */
export function parsePlacementProgress(raw: string | null | undefined, now: number): PlacementProgress | null {
  if (!raw) return null
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (!value || typeof value !== 'object') return null
  const data = value as Partial<PlacementProgress>

  if (data.version !== 1) return null
  if (typeof data.savedAt !== 'number' || !Number.isFinite(data.savedAt)) return null
  if (data.savedAt > now + 60_000 || now - data.savedAt > PLACEMENT_PROGRESS_MAX_AGE_MS) return null
  if (!data.currentLevel || !LEVELS.includes(data.currentLevel)) return null
  if (!data.module || !MODULES.includes(data.module)) return null

  const questions = data.moduleData?.questions
  if (!Array.isArray(questions) || questions.length === 0) return null
  if (typeof data.moduleData?.keyToken !== 'string' || !data.moduleData.keyToken) return null
  if (!Array.isArray(data.selections) || !Array.isArray(data.submissions)) return null
  if (
    typeof data.questionIndex !== 'number' ||
    !Number.isInteger(data.questionIndex) ||
    data.questionIndex < 0 ||
    data.questionIndex >= questions.length
  ) {
    return null
  }
  // One answer per question already passed. The last question may have been
  // answered just before the page closed (module not yet handed in): drop that
  // answer so the student confirms it again on resume.
  let selections = data.selections
  if (data.questionIndex === questions.length - 1 && selections.length === questions.length) {
    selections = selections.slice(0, -1)
  }
  if (selections.length !== data.questionIndex) return null
  // Modules are taken in order, so finished modules must match the position.
  if (data.submissions.length !== MODULES.indexOf(data.module)) return null

  return {
    version: 1,
    savedAt: data.savedAt,
    currentLevel: data.currentLevel,
    module: data.module,
    moduleData: data.moduleData as PlacementQuestionSet,
    questionIndex: data.questionIndex,
    selections,
    submissions: data.submissions,
    playCount: typeof data.playCount === 'number' && data.playCount >= 0 ? data.playCount : 0,
  }
}
