import assert from 'node:assert/strict'
import { projects, projectReport } from '../scripts/catalog/projects.mjs'
const a={id:'gh-1-a',kind:'application',repo:'a/b',description:'experimental Minecraft server',path:''}
const b={...a,id:'gh-1-b',path:'cmd'}
const component={...a,review:{project:'component'}}
assert.deepEqual(projects([component]),[])
assert.deepEqual(projects([component,b])[0].executables.map(x=>x.id),[b.id])
const result=projects([a,b])
assert.equal(result.length,1)
assert.equal(result[0].executables.length,2)
assert.match(projectReport(result),/Check publisher warnings/)
for(const override of [{featured:true},{review:{project:'declined'}},{review:{project:'deferred'}}])
  assert.equal(projects([{...a,...override},b]).length,0)
assert.equal(projects([{...a,excluded:true}]).length,0)
assert.equal(projects([{...a,review:{project:'accepted'}}])[0].state,'accepted')
assert.equal(projects([{...a,review:{project:'deferred'},stale:true}]).length,1)
assert.equal(projects([{...a,kind:'library'}]).length,0)
