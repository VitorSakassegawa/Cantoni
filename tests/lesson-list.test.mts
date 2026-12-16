import assert from 'node:assert/strict'

import { toLessonListItem } from '../lib/lesson-list.ts'

const base = { id: 1, status: 'dada', data_hora: '2026-12-01T18:00:00Z' } as Parameters<typeof toLessonListItem>[0]
const transcript = 'Nota do professor\n\n---\n\n## Transcript imported from Google Meet\n\nfala do aluno'

const heavy = toLessonListItem({
  ...base,
  class_notes: transcript,
  ai_summary_pt: '## Correções\nsegredo do professor',
  ai_summary_en: null,
})
const sent = JSON.stringify(heavy)
assert.equal(sent.includes('fala do aluno'), false)
assert.equal(sent.includes('segredo do professor'), false)
assert.equal(heavy.class_notes, 'Nota do professor')
assert.equal(heavy.has_transcript, true)
assert.equal(heavy.has_summary, true)

const light = toLessonListItem({ ...base, class_notes: 'Só notas' })
assert.equal(light.class_notes, 'Só notas')
assert.equal(light.has_transcript, false)
assert.equal(light.has_summary, false)

console.log('lesson-list tests passed')
