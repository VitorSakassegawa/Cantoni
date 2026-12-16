import assert from 'node:assert/strict'

import { toLessonListItem } from '../lib/lesson-list.ts'
import { assertStudentCanCancel, isAwaitingCompletion } from '../lib/lesson-reschedule.ts'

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

// A past lesson nobody closed is not an upcoming one.
const start = '2026-06-02T23:00:00Z'
const at = (minutes: number) => new Date(new Date(start).getTime() + minutes * 60_000)
const open = { status: 'agendada', data_hora: start, duracao_minutos: 45 }
assert.equal(isAwaitingCompletion(open, at(-1)), false)
assert.equal(isAwaitingCompletion(open, at(44)), false) // in progress: still needs the Meet link
assert.equal(isAwaitingCompletion(open, at(45)), true)
assert.equal(isAwaitingCompletion({ ...open, status: 'confirmada', duracao_minutos: null }, at(45)), true)
for (const status of ['dada', 'falta', 'cancelada', 'remarcada', 'pendente_remarcacao']) {
  assert.equal(isAwaitingCompletion({ ...open, status }, at(9999)), false)
}
assert.equal(toLessonListItem({ ...base, status: 'agendada', data_hora: '2020-01-01T10:00:00Z' }).awaiting_completion, true)
assert.equal(toLessonListItem({ ...base, status: 'agendada', data_hora: '2999-01-01T10:00:00Z' }).awaiting_completion, false)

// The student cannot turn a lesson that already started into a charged one.
assert.doesNotThrow(() => assertStudentCanCancel(start, at(-1)))
assert.throws(() => assertStudentCanCancel(start, at(0)), /já começou/)
assert.throws(() => assertStudentCanCancel(start, at(9999)), /já começou/)

console.log('lesson-list tests passed')
