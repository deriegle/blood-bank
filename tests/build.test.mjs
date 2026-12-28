import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from '../scripts/build.mjs';
import { siteServer } from '../scripts/serve.mjs';

const item = {
  id: 'queue.events', name: 'events', repo: 'owner/test', path: 'pkg/events',
  stars: 23, official: false, description: 'An event bus',
  versions: [{ tag: 'v1.2', sha: 'a'.repeat(40), dependencies: ['redis'], capabilities: ['Net'] }]
};

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'bank-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const dir of ['data', 'web/css', 'skills/blood-bank']) {
    await mkdir(join(root, dir), { recursive: true });
  }
  await writeFile(join(root, 'web/index.html'), 'Bank');
  await writeFile(join(root, 'web/css/site.css'), 'body{}');
  await writeFile(join(root, 'skills/blood-bank/SKILL.md'), '# Agent guide');
  const catalog = packages => writeFile(join(root, 'data/catalog.json'),
    JSON.stringify({ generated_at: '2026-12-28T00:00:00Z', packages }));
  await catalog([item]);
  return { root, catalog, dist: join(root, 'dist') };
}

test('build removes obsolete public catalog files and keeps the source outside dist', async t => {
  const { root,dist,catalog }=await fixture(t)
  await mkdir(join(dist,'api/v1'),{recursive:true})
  await writeFile(join(dist,'api/v1/index.json'),'old snapshot')
  const first=await build(root)
  assert.deepEqual(first,await build(root))
  for (const path of ['api/v1/index.json','data/catalog.json']) {
    await assert.rejects(readFile(join(dist,path)),{code:'ENOENT'})
  }
  await catalog([{...item,id:'other'}])
  assert.notEqual((await build(root)).snapshot_id,first.snapshot_id)
})

test('invalid snapshots and missing inputs leave the last successful build intact', async t => {
  const { root, dist, catalog } = await fixture(t);
  await build(root);
  for (const packages of [[], [item, item], [{ ...item, id: '../secret' }],
    [{ ...item, versions: [] }], [{ ...item, versions: [...item.versions, ...item.versions] }]]) {
    await catalog(packages);
    await assert.rejects(build(root), /Empty|duplicate|Invalid/);
  }
  await catalog([item]);
  await rm(join(root, 'skills/blood-bank/SKILL.md'));
  await assert.rejects(build(root), { code: 'ENOENT' });
  assert.equal(await readFile(join(dist, 'SKILL.md'), 'utf8'), '# Agent guide');
});

test('server reads static files, supports HEAD and rejects writes and directory escapes', async t => {
  const { root, dist } = await fixture(t);
  await build(root);
  await symlink(join(root, 'data'), join(dist, 'leak'));
  await mkdir(join(dist, 'preview'));
  await writeFile(join(dist, 'preview/index.html'), 'Design preview');
  const server = await siteServer(dist);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const get = (path, method = 'GET') => fetch(`http://127.0.0.1:${server.address().port}${path}`, { method });
  for (const [path, expected] of [
    ['/', 'Bank'], ['/css/site.css?v=1', 'body{}'], ['/SKILL.md', '# Agent guide'],
    ['/skills/blood-bank/SKILL.md', '# Agent guide']
  ]) {
    assert.equal(await (await get(path)).text(), expected);
  }
  for(const path of ['/api/v1/index.json','/data/catalog.json','/api/v1/packages/unknown.json']) assert.equal((await get(path)).status,404)
  const discovery=await (await get('/api/discovery')).json()
  assert.equal(discovery.package_count,1)
  const response = await get(discovery.endpoints.search.path+'?q=events&includeThirdParty=true');
  assert.equal(response.headers.get('access-control-allow-origin'), '*');

  assert.match(response.headers.get('content-type'), /^application\/json/);
  const {items}=await response.json()
  assert.equal(items[0].id,item.id)
  assert.ok(!items[0].versions)
  const detail=await (await get(discovery.endpoints.package.path.replace('{id}',items[0].id))).json()
  assert.deepEqual(detail.package,item)
  assert.equal(await (await get('/', 'HEAD')).text(), '');
  assert.equal((await get('/', 'POST')).status, 405);
  assert.equal((await get('/api/v1/missing.json')).status, 404);
  assert.equal((await get('/%2e%2e%2fdata/catalog.json')).status, 400);
  assert.equal((await get('/leak/catalog.json')).status, 404);
  assert.equal((await get('/%xx')).status, 400);
});
