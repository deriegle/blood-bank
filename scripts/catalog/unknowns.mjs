import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { audit, read } from './catalog.mjs'

// Compare identities, never totals. Resolving one entry cannot pay for a new
// unknown, and a previously classified ID cannot regress to unknown.
export function markUnknowns(rows, baseline) {
  const existing = new Set(baseline.filter(r => r.kind === 'unknown' && !r.excluded).map(r => r.id))
  const added = []
  for (const row of rows) {
    row.newUnknown = row.kind === 'unknown' && !row.excluded && !existing.has(row.id)
    if (row.newUnknown) added.push(row)
  }
  return added
}

// Build the trusted base in isolation so changes to the classifier itself
// cannot silently reclassify the baseline. Never switch or edit the checkout.
export function baseRows(ref) {
  const sha = execFileSync('git',['rev-parse','--verify','--end-of-options',ref+'^{commit}'],{encoding:'utf8'}).trim()
  const dir = mkdtempSync(join(tmpdir(),'bank-classification-'))
  const maxBuffer = 96 * 1024 * 1024
  try {
    const cwd = execFileSync('git',['rev-parse','--show-toplevel'],{encoding:'utf8'}).trim()
    const archive = execFileSync('git',['archive',sha],{cwd,maxBuffer})
    execFileSync('tar',['-xf','-','-C',dir],{input:archive})
    const file = join(dir,'data/catalog-overrides.json')
    const legacy = !existsSync(file)
    let bank = resolve('bank')
    if (legacy) {
      // The original main branch predates the review command. Its exact
      // classifier is preserved as original_kind in the audit's before field.
      writeFileSync(file,'{}')
    } else {
      execFileSync('blood',['pkg','fetch','--offline'],{cwd:dir})
      execFileSync('blood',['build','bank.main','-o','bank'],{cwd:dir})
      bank = join(dir,'bank')
    }
    const raw = JSON.parse(execFileSync(bank,['review'],{cwd:dir,maxBuffer}))
    if (legacy) return raw.rows.map(r => ({id:r.package.id,kind:r.before}))
    return audit(raw,read(file),[],read(join(dir,'data/census.json'))).rows
  } finally {
    rmSync(dir,{recursive:true,force:true})
  }
}

export function checkUnknowns(added) {
  console.log(added.length+' newly unclassified packages')
  if (!added.length) return
  for (const r of added) console.error('  '+JSON.stringify([r.id,r.repo,r.path || '/',r.name]))
  console.error('Inspect these IDs in dist/catalog-audit.json. Update the classifier or data/catalog-overrides.json per DEVELOPMENT.md and rerun npm run catalog:check.')
  process.exitCode = 1
}
