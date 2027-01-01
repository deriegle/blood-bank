import assert from 'node:assert/strict'
import { markUnknowns } from '../scripts/catalog/unknowns.mjs'
const unknown = id => ({id,kind:'unknown',name:'same'})
const library = id => ({...unknown(id),kind:'library'})
const excluded = id => ({...unknown(id),excluded:true})
const baseline = [unknown('old'),unknown('resolved'),library('regression'),excluded('unhidden')]
const rows = [unknown('old'),library('resolved'),unknown('new'),unknown('regression'),
              unknown('unhidden'),excluded('excluded'),library('new-library')]
assert.deepEqual(markUnknowns(rows,baseline).map(r=>r.id), ['new','regression','unhidden'])
assert.deepEqual(markUnknowns([unknown('replacement')],[unknown('removed')]).map(r=>r.id),['replacement'])
assert.deepEqual(markUnknowns(rows,structuredClone(rows)),[])
assert.equal(rows.some(r=>r.newUnknown),false)
