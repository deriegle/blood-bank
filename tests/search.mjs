import assert from 'node:assert/strict'

// Reviewed tasks and acceptable IDs. Use identifiers, not counts, so new packages
// can legitimately enter the results. Empty and ambiguous cases have separate tests.
const tasks = [
  ['Redis', 'redis'], ['queue', 'eventemitter'], ['WebSocket', 'http'],
  ['JWT', 'jwt'], ['SQLite', 'bsqlite', 'sql.sqlite'], ['postgres', 'pg'],
  ['regular expression', 'regex'], ['HTTP/2', 'http'], ['json web token', 'jwt'],
  ['protocol buffers', 'proto'], ['OpenTelemetry', 'otel', 'log.otlp'], ['markdown', 'md'],
  ['zip', 'zip'], ['csv', 'csv'], ['svg', 'svg'], ['grpc', 'grpc'],
  ['time zones', 'time'], ['yaml', 'yaml'], ['semver', 'semver'],
  ['prometheus', 'metrics'], ['Redis client', 'redis'], ['graph', 'graph'],
  ['pub/sub', 'eventemitter'], ['SQLite 3', 'bsqlite'],
]

export async function verifySearch(page, base) {
  const misses = []
  for (const [q, ...accepted] of tasks) {
    const path = '/search?' + new URLSearchParams({ q })
    const response = await page.request.get(base + '/api/v1' + path)
    assert.ok(response.ok(), q)
    const { items } = await response.json()
    if (!items.slice(0, 3).some(item => accepted.includes(item.id))) misses.push(q)
    if (accepted.includes(q.toLowerCase())) assert.equal(items[0]?.id, q.toLowerCase(), q)
    const fragment = await page.request.get(base + path, { headers: { 'HX-Request': 'true' } })
    const ids = [...(await fragment.text()).matchAll(/href=["']\/package\/([^"']+)["']/g)].map(m => m[1])
    assert.deepEqual(ids, items.map(item => item.id), q + ' must have identical HTML and API ordering')
  }
  assert.ok(misses.length / tasks.length <= 0.1, 'Missed top three for ' + misses.join(', '))
  console.log('Relevant top-three search results for ' + (tasks.length - misses.length) + '/' + tasks.length + ' tasks')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base + '/search?q=redis')
  const first = await page.locator('a.package').first().boundingBox()
  assert.ok(first.y + first.height <= 844, 'First result visible without scrolling')
  await page.selectOption('#capability', 'net')
  await page.waitForURL(/capability=net/)
  await page.selectOption('#ffi', 'false')
  await page.waitForURL(/ffi=false/)
  assert.equal(await page.inputValue('#capability'), 'net')
  assert.equal(await page.inputValue('#search'), 'redis')
  await page.goBack()
  await page.waitForFunction(() => document.querySelector('#ffi')?.value === 'any')
  assert.equal(await page.inputValue('#capability'), 'net')
  await page.goto(base + '/search?q=csv')
  await page.selectOption('#verifiedFor', '0.0.25')
  await page.waitForURL(/verifiedFor=0.0.25/)
  const csv = page.locator('a.package[href="/package/csv?version=v0.0.25"]')
  await csv.waitFor()
  assert.match(await csv.textContent(), /v0\.0\.25/)
  await csv.click()
  await page.waitForURL(/package\/csv\?version=v0\.0\.25/)
  assert.match(await page.locator('.detail').innerText(), /Type check passed/)
  await page.goBack()
  await page.waitForSelector('#verifiedFor')
  assert.equal(await page.inputValue('#verifiedFor'), '0.0.25')
  await page.goto(base + '/search?verifiedFor=99.0.0')
  assert.match(await page.locator('.empty').innerText(), /No matching packages/)
  await page.goto(base + '/search?kind=example')
  const example = page.locator('a.package').first()
  await example.waitFor()
  assert.match(await example.textContent(), /example/)
  await example.click()
  await page.locator('.detail h1').waitFor()
}
