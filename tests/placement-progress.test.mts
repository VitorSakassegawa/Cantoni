import assert from 'node:assert/strict'

import {
  PLACEMENT_PROGRESS_MAX_AGE_MS,
  parsePlacementProgress,
  placementProgressKey,
} from '../lib/placement-progress.ts'

const NOW = 1_800_000_000_000

const question = (id: number) => ({ id, question: `Q${id}`, options: ['a', 'b', 'c', 'd'] })
const base = {
  version: 1,
  savedAt: NOW - 60_000,
  currentLevel: 'B1',
  module: 'reading',
  moduleData: { module: 'reading', text: 'A text', questions: [question(1), question(2), question(3)], keyToken: 'tok' },
  questionIndex: 1,
  selections: [{ id: 1, selected: 2 }],
  submissions: [{ keyToken: 'tok0', selections: [], meta: [] }],
  playCount: 0,
}
const raw = (override: Record<string, unknown> = {}) => JSON.stringify({ ...base, ...override })

// Valid progress round-trips.
const ok = parsePlacementProgress(raw(), NOW)
assert.ok(ok)
assert.equal(ok.currentLevel, 'B1')
assert.equal(ok.questionIndex, 1)
assert.equal(ok.selections.length, 1)

// Empty, malformed or foreign values are ignored.
assert.equal(parsePlacementProgress(null, NOW), null)
assert.equal(parsePlacementProgress('', NOW), null)
assert.equal(parsePlacementProgress('{not json', NOW), null)
assert.equal(parsePlacementProgress('"text"', NOW), null)
assert.equal(parsePlacementProgress(raw({ version: 2 }), NOW), null)

// Too old to be graded, or dated in the future.
assert.equal(parsePlacementProgress(raw({ savedAt: NOW - PLACEMENT_PROGRESS_MAX_AGE_MS - 1 }), NOW), null)
assert.equal(parsePlacementProgress(raw({ savedAt: NOW + 5 * 60_000 }), NOW), null)
assert.ok(parsePlacementProgress(raw({ savedAt: NOW - PLACEMENT_PROGRESS_MAX_AGE_MS + 1000 }), NOW))

// Unknown level or module.
assert.equal(parsePlacementProgress(raw({ currentLevel: 'C2' }), NOW), null)
assert.equal(parsePlacementProgress(raw({ module: 'speaking' }), NOW), null)

// No questions or no answer token: nothing to resume.
assert.equal(parsePlacementProgress(raw({ moduleData: { ...base.moduleData, questions: [] } }), NOW), null)
assert.equal(parsePlacementProgress(raw({ moduleData: { ...base.moduleData, keyToken: '' } }), NOW), null)

// Position must be inside the module and agree with the answers given.
assert.equal(parsePlacementProgress(raw({ questionIndex: 3 }), NOW), null)
assert.equal(parsePlacementProgress(raw({ questionIndex: -1 }), NOW), null)
assert.equal(parsePlacementProgress(raw({ questionIndex: 1.5 }), NOW), null)
assert.equal(parsePlacementProgress(raw({ selections: [] }), NOW), null)

// Last question answered but module not handed in: resume on that question.
const lastAnswered = parsePlacementProgress(
  raw({ questionIndex: 2, selections: [{ id: 1, selected: 0 }, { id: 2, selected: 1 }, { id: 3, selected: 2 }] }),
  NOW
)
assert.ok(lastAnswered)
assert.equal(lastAnswered.selections.length, 2)

// Reload while the second module is still being generated: the first one is fully
// answered and not handed in yet, so it resumes on its last question.
const waitingNext = parsePlacementProgress(
  raw({
    module: 'grammar',
    questionIndex: 2,
    selections: [{ id: 1, selected: 0 }, { id: 2, selected: 1 }, { id: 3, selected: 2 }],
    submissions: [],
  }),
  NOW
)
assert.ok(waitingNext)
assert.equal(waitingNext.module, 'grammar')
assert.equal(waitingNext.questionIndex, 2)
assert.equal(waitingNext.selections.length, 2)
assert.equal(waitingNext.submissions.length, 0)

// Finished modules must match the module in progress (reading is the 2nd).
assert.equal(parsePlacementProgress(raw({ submissions: [] }), NOW), null)
assert.equal(parsePlacementProgress(raw({ module: 'grammar' }), NOW), null)

// A bad play count falls back to zero instead of discarding the test.
assert.equal(parsePlacementProgress(raw({ playCount: 'x' }), NOW)?.playCount, 0)

// Each student has their own slot on a shared device.
assert.notEqual(placementProgressKey('a'), placementProgressKey('b'))

console.log('placement-progress tests passed')
