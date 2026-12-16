import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

// aulas.class_notes and ai_summary_* are not readable with a user session
// (migration 20261216120000). A query that names them, or asks for `*`, fails
// with "permission denied" unless it uses the service-role client.
const LOCKED = /\*|class_notes|ai_summary_(pt|en)/
const QUERY = /(\w+)\s*\.from\('aulas'\)\s*\.select\(\s*(['"`])([\s\S]*?)\2([\s\S]*?)(?=\n\s*\n|\.from\(|$)/g
const FILTER = /\.(eq|neq|is|not|or|order|filter|ilike|like)\(\s*['"`](class_notes|ai_summary_(pt|en))/

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    return entry.isDirectory() ? files(full) : /\.tsx?$/.test(entry.name) ? [full] : []
  })
}

function violations(content: string) {
  const found: string[] = []
  for (const [, receiver, , columns, rest] of content.matchAll(QUERY)) {
    if (!LOCKED.test(columns) && !FILTER.test(rest)) continue
    const isService =
      receiver === 'serviceSupabase' ||
      (new RegExp(`const ${receiver} = await createServiceClient\\(\\)`).test(content) &&
        !new RegExp(`const ${receiver} = await createClient\\(\\)`).test(content))
    if (!isService) found.push(`${receiver}: ${columns.trim().slice(0, 60)}`)
  }
  return found
}

// The check itself must catch the mistakes it exists for.
assert.equal(violations("await supabase\n  .from('aulas')\n  .select('*')").length, 1)
assert.equal(violations("supabase.from('aulas').select('id, class_notes')").length, 1)
assert.equal(violations("supabase.from('aulas').select('id').is('ai_summary_pt', null)").length, 1)
assert.equal(violations("supabase.from('aulas').select('id, status')").length, 0)
assert.equal(violations("serviceSupabase.from('aulas').select('*')").length, 0)

const problems = ['app', 'components', 'lib'].flatMap((dir) =>
  files(dir).flatMap((file) => violations(fs.readFileSync(file, 'utf8')).map((problem) => `${file} -> ${problem}`))
)
assert.deepEqual(problems, [], `Locked lesson columns read with a user session:\n${problems.join('\n')}`)

console.log('lesson-text-access tests passed')
