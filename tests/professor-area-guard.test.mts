import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

// The teacher area is closed to students by one layout above all of its pages.
// Client pages cannot check the role on the server, so removing this layout
// would reopen them without any other test noticing.
const layoutPath = path.join(process.cwd(), 'app', '(dashboard)', 'professor', 'layout.tsx')

assert.ok(fs.existsSync(layoutPath), 'app/(dashboard)/professor/layout.tsx must exist')

const source = fs.readFileSync(layoutPath, 'utf8')

assert.doesNotMatch(source, /^\s*['"]use client['"]/m, 'the guard must run on the server')
assert.match(source, /await getSession\(\)/, 'the guard must read the signed-in session')
assert.match(source, /if \(!user\) redirect\('\/login'\)/, 'signed-out visitors go to the login')
assert.match(
  source,
  /if \(profile\?\.role !== 'professor'\) redirect\('\/aluno'\)/,
  'anyone who is not the teacher goes back to the student area'
)

// The layout keeps the screen away from students, but Next.js still renders a
// page's Server Component alongside it. A teacher page that reads data on the
// server must therefore compare the role itself before reading.
function collectPages(dir: string, acc: string[] = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) collectPages(fullPath, acc)
    else if (entry.name === 'page.tsx') acc.push(fullPath)
  }
  return acc
}

const unguarded = collectPages(path.dirname(layoutPath)).filter((pagePath) => {
  const page = fs.readFileSync(pagePath, 'utf8')
  if (/^\s*['"]use client['"]/m.test(page)) return false
  const readsOnServer = /getSession\(|createClient\(|createServiceClient\(/.test(page)
  return readsOnServer && !/role\s*!==\s*'professor'/.test(page)
})

assert.deepEqual(
  unguarded.map((pagePath) => path.relative(process.cwd(), pagePath)),
  [],
  'teacher pages that read data on the server must check the role first'
)

console.log('professor-area-guard tests passed')
