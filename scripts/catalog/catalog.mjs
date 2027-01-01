import { projects, projectReport } from './projects.mjs'
import { execFileSync } from 'node:child_process'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'

export const read = file => JSON.parse(readFileSync(file, 'utf8'))
export const decisions = 'data/catalog-overrides.json'
export const key = id => /^gh-(\d+)-/.exec(id)?.[1] ?? id
const listed = kind => ['library', 'unknown'].includes(kind)
export function audit(raw, overrides, allowed, census) {
  const reviews = (overrides.decisions ?? []).map(r=>({visibility:'default',project:'pending',...r}))
  for (const id of overrides.components ?? []) {
    reviews.push({id,kind:'application',project:'component',visibility:'default',persistent:true})
  }
  for (const id of overrides.ignored ?? [])
    reviews.push({id,kind:'auto',visibility:'exclude',project:'pending',persistent:true})
  const byId = new Map(reviews.map(r => [r.id, r]))
  const blocked = new Set(reviews.filter(r => r.visibility === 'block').map(r => key(r.id)))
  const repos = new Map(census.repositories.map(({repo}) => [repo.full_name,repo]))
  const owners = new Map()
  const uses = new Map()
  const local = new Map()
  for (const {package:p} of raw.rows) {
    const owner = p.repo.split('/')[0].toLowerCase()
    owners.set(owner,(owners.get(owner) ?? 0)+1)
    for (const name of p.manifest?.dependencies ?? p.versions[0]?.dependencies ?? []) {
      uses.set(name, (uses.get(name) ?? 0) + 1)
      if (!p.manifest || p.name === name || p.manifest.blood_deps?.includes(name)) continue
      const key = p.repo+'/'+name
      if (!local.has(key)) local.set(key,new Set())
      local.get(key).add(p.path || '(root)')
    }
  }
  const rows = raw.rows.map(({before,revision,mixed,package:p}) => {
    const {id,repo,path,name,official,kind,kind_reason:reason,description} = p
    const review = byId.get(id)
    const excluded = !official && (blocked.has(key(id)) || review?.visibility === 'exclude')
    const stale = !!review && (review.persistent ? review.project==='component' && p.versions.length>0 :
      review.revision !== revision || review.repo !== repo)
    const meta = repos.get(repo)
    const latest = p.manifest ?? p.versions[0]
    const pin = p.versions.find(v => v.probe?.archive_sha256)
    const eligible = !excluded && !stale && kind === 'library' && (official || (allowed.includes(id) && !!pin))
    const visible = !excluded && listed(kind)
    return {id,repo,path,name,official,revision,before,kind,reason,description,review,stale,
      published:p.versions.length>0,consumers:[...(local.get(repo+'/'+name) ?? [])], mixed,
      needsReview:!official && !excluded && (stale || (mixed && !review)),
      excluded,visible,visibilityChanged:listed(before)!==visible,changed:before !== kind || listed(before) !== visible,
      eligible,allowlisted:allowed.includes(id),reviewedTag:pin?.tag,latestTag:latest?.tag,
      verified:p.versions.some(v => v.compatibility?.status === 'passed'),
      entry:latest?.entry,dependencies:latest?.dependencies,capabilities:latest?.capabilities,
      ownerCount:owners.get(repo.split('/')[0].toLowerCase()),references:uses.get(name) ?? 0, about:meta?.description,activity:meta?.pushed_at,
      featured:raw.featured.some(x => x && x.toLowerCase() === repo.toLowerCase())}
  })
  const summary = {}
  for (const group of ['official','community','all']) {
    const items = rows.filter(r => group === 'all' || r.official === (group === 'official'))
    const count = fn => items.filter(fn).length
    const kinds = {}
    for (const r of items) kinds[r.kind] = (kinds[r.kind] ?? 0) + 1
    summary[group] = {repositories:new Set(items.map(r => r.repo)).size, manifests:items.length,
      before:count(r => listed(r.before)), visible:count(r => r.visible), eligible:count(r => r.eligible),
      changed:count(r => r.changed), visibilityChanges:count(r=>r.visibilityChanged), excluded:count(r => r.excluded), stale:count(r => r.stale), kinds}
  }
  const publishers = Array.from(owners,([owner,manifests])=>({owner,manifests}))
    .sort((a,b)=>b.manifests-a.manifests || a.owner.localeCompare(b.owner,'en'))
  return {snapshot:raw.snapshot_id,publishers, rules:4, summary, rows, candidates:projects(rows),
    missingReviews:reviews.filter(r => !rows.some(x => x.id === r.id))}
}

export function load() {
  const raw = JSON.parse(execFileSync('./bank',['review'],{maxBuffer:64*1024*1024}))
  return audit(raw,read(decisions),read('checks/daytona/allowlist.json'),read('data/census.json'))
}

export function report(data) {
  mkdirSync('dist',{recursive:true})
  writeFileSync('dist/project-candidates.json',JSON.stringify(data.candidates,null,2)+'\n')
  writeFileSync('dist/project-candidates.md',projectReport(data.candidates))
  console.log(data.candidates.length+' projects in dist/project-candidates.md')
  writeFileSync('dist/catalog-audit.json', JSON.stringify(data,null,2)+'\n')
  const lines = ['# Catalog classification audit', '', 'Snapshot '+data.snapshot+' · Rules '+data.rules,'',
    '| Source | Repos | Manifests | Listed before | Listed now | Eligible | Changed | Visibility changes | Excluded | Stale |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|']
  for (const [group,{kinds,...counts}] of Object.entries(data.summary)) {
    lines.push('| '+[group,...Object.values(counts)].join(' | ')+' |')
  }
  const changes = data.rows.filter(r => r.changed || r.stale)
  lines.push('','Kinds across all manifests: '+JSON.stringify(data.summary.all.kinds),
    '', 'Conflicting signals or stale decisions needing review: '+data.rows.filter(r=>r.needsReview).length,
    '', 'Missing review targets: '+data.missingReviews.length,'','## Largest publishers by manifest count','',
    ...data.publishers.slice(0,10).map(p=>'- '+p.owner+' · '+p.manifests),'','## Changes and stale reviews','',
    'Reference counts match dependency names and may include unrelated namesakes.','')
  for (const r of changes) {
    const flags = ['official','allowlisted','verified','stale','excluded'].filter(k => r[k])
    lines.push('- '+[r.id,r.repo,r.path || '/',r.before+' → '+r.kind,r.reason,
      r.visible?'listed':'hidden',r.references+' references',...flags].join(' · '))
  }
  writeFileSync('dist/catalog-audit.md',lines.join('\n')+'\n')
  console.table(Object.entries(data.summary).map(([source,{kinds,...counts}]) => ({source,...counts})))
  console.log('See dist/catalog-audit.md and dist/catalog-audit.json')
}
