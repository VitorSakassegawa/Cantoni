import assert from 'node:assert/strict'

import {
  activityDraftSchema,
  lessonAnalysisSchema,
  parseAIPayload,
  placementInsightsSchema,
  placementQuestionsSchema,
} from '../lib/ai-schemas.ts'

// A well-formed lesson analysis passes through.
const good = parseAIPayload(
  lessonAnalysisSchema,
  {
    summary_en: 'EN',
    summary_pt: 'PT',
    vocabulary: [{ word: 'cat', translation: 'gato', example: 'A cat.' }],
    homework: 'Read page 3',
    due_date: '2026-12-20',
    skill_scores: { speaking: 7, listening: '8', reading: null, writing: 6.5 },
  },
  'o resumo'
)
assert.equal(good.vocabulary.length, 1)
assert.equal(good.skill_scores?.listening, 8)
assert.equal(good.skill_scores?.reading, null)

// Bad vocabulary entries are dropped, the good ones survive.
const mixed = parseAIPayload(
  lessonAnalysisSchema,
  {
    summary_pt: 'PT',
    vocabulary: [
      { word: 'dog', translation: 'cachorro' },
      { word: '', translation: 'vazio' },
      { word: 'no-translation' },
      'just a string',
      null,
      { word: 'bird', translation: 'pássaro', example: 42 },
    ],
  },
  'o resumo'
)
assert.deepEqual(
  mixed.vocabulary.map((entry) => entry.word),
  ['dog', 'bird']
)
assert.equal(mixed.vocabulary[1].example, undefined)

// Wrong types on single fields fall back instead of failing the whole summary.
const sloppy = parseAIPayload(
  lessonAnalysisSchema,
  { summary_en: { nested: true }, vocabulary: 'none', homework: 12, skill_scores: 'high' },
  'o resumo'
)
assert.equal(sloppy.summary_en, null)
assert.deepEqual(sloppy.vocabulary, [])
assert.equal(sloppy.homework, '12')
assert.equal(sloppy.skill_scores, null)

// A non-numeric score is cleared, the others stay.
const scores = parseAIPayload(lessonAnalysisSchema, { skill_scores: { speaking: 'great', listening: 5 } }, 'o resumo')
assert.equal(scores.skill_scores?.speaking, null)
assert.equal(scores.skill_scores?.listening, 5)

// Vocabulary is capped.
const many = parseAIPayload(
  lessonAnalysisSchema,
  { vocabulary: Array.from({ length: 200 }, (_, i) => ({ word: `w${i}`, translation: `t${i}` })) },
  'o resumo'
)
assert.equal(many.vocabulary.length, 60)

// Not an object at all: a clear error, not a crash further down.
for (const payload of [null, 'text', 42, ['a']]) {
  assert.throws(() => parseAIPayload(lessonAnalysisSchema, payload, 'o resumo'), /formato inesperado/)
  assert.throws(() => parseAIPayload(activityDraftSchema, payload, 'a atividade'), /formato inesperado/)
  assert.throws(() => parseAIPayload(placementQuestionsSchema, payload, 'as questões'), /formato inesperado/)
}

// Envelopes keep lists as lists.
assert.deepEqual(parseAIPayload(activityDraftSchema, { titulo: 5, questoes: 'x' }, 'a atividade'), {
  titulo: undefined,
  questoes: [],
})
assert.equal(parseAIPayload(activityDraftSchema, { titulo: 'T', questoes: [{}, {}] }, 'a atividade').questoes.length, 2)
assert.deepEqual(parseAIPayload(placementQuestionsSchema, { questions: [1, 2] }, 'as questões').questions, [1, 2])
assert.equal(parseAIPayload(placementQuestionsSchema, { text: 9, questions: [] }, 'as questões').text, null)

// Insights: strings only, at most four per list.
const insights = parseAIPayload(
  placementInsightsSchema,
  { strengths: ['a', '', 3, 'b', 'c', 'd', 'e'], gaps: 'none' },
  'a análise'
)
assert.deepEqual(insights.strengths, ['a', 'b', 'c', 'd'])
assert.deepEqual(insights.gaps, [])
assert.deepEqual(insights.firstLessonsFocus, [])

console.log('ai-schemas tests passed')
