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

// Pasted by hand: no import header, so it is recognised by its shape.
const pasted = Array.from({ length: 12 }, (_, i) => `${i % 2 ? 'Teacher' : 'Ana'}: fala colada ${i}`).join('\n')
for (const notes of [pasted, `Revisar verbos\n\n${pasted}`, `${pasted}\n\n---\n\n## Transcript imported from Google Meet\n\nfala`]) {
  const item = toLessonListItem({ ...base, class_notes: notes })
  assert.equal(item.class_notes, null)
  assert.equal(item.has_transcript, true)
}
assert.equal(toLessonListItem({ ...base, class_notes: 'palavra '.repeat(2000) }).class_notes, null)

// The teacher's own notes stay visible, even when they have labels on every line.
for (const notes of [
  Array.from({ length: 30 }, (_, i) => `word${i}: tradução ${i}`).join('\n'),
  'Tema: viagens\nErros: she go, he have\nVocabulário: boarding pass\nPróxima aula: passado simples',
  'Ana: ótima pronúncia\nAna: revisar o passado\nAna: praticar perguntas',
]) {
  const item = toLessonListItem({ ...base, class_notes: notes })
  assert.equal(item.class_notes, notes)
  assert.equal(item.has_transcript, false)
}

console.log('lesson-list tests passed')
