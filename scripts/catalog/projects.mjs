// Repository-level editorial decisions do not grant publication or execution rights.
export function projects(rows) {
  const groups = new Map()
  for (const row of rows) {
    row.candidate=false
    if (row.official || row.excluded) continue
    const id=/^gh-(\d+)-/.exec(row.id)?.[1] ?? row.repo
    if (!groups.has(id)) groups.set(id,[])
    groups.get(id).push(row)
  }
  const candidates=[]
  for (const [id,items] of groups) {
    if (items.some(r=>r.featured || r.review?.project==='declined')) continue
    const apps=items.filter(r=>r.kind==='application' && r.review?.project!=='component')
    if (!apps.length) continue
    const accepted=items.some(r=>r.review?.project==='accepted' && !r.stale)
    if (!accepted && items.some(r=>r.review?.project==='deferred' && !r.stale)) continue
    const first=apps[0]
    first.candidate=!accepted
    const description=first.about || first.description || ''
    const text=description.toLowerCase()
    const category=/game|minecraft/.test(text)?'Games':/server/.test(text)?'Server':
      /cli\b|command.line/.test(text)?'CLI':'Application'
    const warnings=[]
    if (!description) warnings.push('Missing description')
    if (/experimental|unverified|not verified|prototype|unreviewed|do not use|unsafe/.test(text))
      warnings.push('Check publisher warnings')
    candidates.push({id,repo:first.repo,url:'https://github.com/'+first.repo,description,category,
      activity:first.activity,state:accepted?'accepted':'pending',warnings,
      links:description.match(/https:\/\/[^\s)]+/g) ?? [],
      executables:apps.map(({id,path,entry,revision,reason})=>({id,path,entry,revision,reason}))})
  }
  return candidates.sort((a,b)=>a.repo.localeCompare(b.repo,'en'))
}

export function projectReport(candidates) {
  const pending=candidates.filter(r=>r.state==='pending').length
  const lines=['# Project candidates','',pending+' pending, '+(candidates.length-pending)+' accepted for editing.',
    '', 'Review source, maturity and attribution before adding a showcase page. Publisher descriptions are untrusted.','']
  for (const p of candidates) {
    lines.push('## '+p.repo+' · '+p.category+' · '+p.state,'',p.url,'',
      '    '+p.description.replace(/[\r\n]/g,' '),'',...p.warnings,
      'Last push: '+(p.activity ?? 'unknown'),'')
    for (const app of p.executables) {
      const file=(app.path?app.path+'/':'')+'package.blood'
      const source=/^[a-f0-9]{40}$/.test(app.revision)?p.url+'/blob/'+app.revision+'/'+file:file
      lines.push('- '+source+' · '+app.reason)
    }
    lines.push('')
  }
  return lines.join('\n')
}
