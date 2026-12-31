import assert from 'node:assert/strict'

// Reviewed tasks and acceptable IDs. Use identifiers, not counts, so new packages
// can legitimately enter the results. Empty and ambiguous cases have separate tests.
const tasks = [
  ['Redis', 'redis'], ['queue', 'gh-1511881673-23fe1c9bc122fc43'], ['WebSocket', 'http'],
  ['JWT', 'jwt'], ['SQLite', 'bsqlite', 'sql.sqlite'], ['postgres', 'pg'],
  ['regular expression', 'regex'], ['HTTP/2', 'http'], ['json web token', 'jwt'],
  ['protocol buffers', 'proto'], ['OpenTelemetry', 'otel', 'log.otlp'], ['markdown', 'md'],
  ['zip', 'zip'], ['csv', 'csv'], ['svg', 'svg'], ['grpc', 'grpc'],
  ['time zones', 'time'], ['yaml', 'yaml'], ['semver', 'semver'],
  ['prometheus', 'metrics'], ['Redis client', 'redis'], ['graph', 'graph'],
  ['pub/sub', 'gh-1511881673-23fe1c9bc122fc43'], ['SQLite 3', 'bsqlite'],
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
  await page.click('#filter-trigger')
  await page.selectOption('#capability', 'net')
  await page.click('#filter-apply')
  await page.waitForURL(/capability=net/)
  await page.click('#filter-trigger')
  await page.selectOption('#ffi', 'false')
  await page.click('#filter-apply')
  await page.waitForURL(/ffi=false/)
  assert.equal(await page.inputValue('#capability'), 'net')
  assert.equal(await page.inputValue('#search'), 'redis')
  await page.goBack()
  await page.waitForFunction(() => document.querySelector('#ffi')?.value === 'any')
  assert.equal(await page.inputValue('#capability'), 'net')
  await page.goto(base + '/search?q=ui.terminal')
  await page.click('#filter-trigger')
  await page.selectOption('#verifiedFor', '0.0.28')
  await page.click('#filter-apply')
  await page.waitForURL(/verifiedFor=0.0.28/)
  await page.click('a.package[href="/package/ui.terminal?version=v0.0.28"]')
  await page.waitForURL(/package\/ui\.terminal\?version=v0\.0\.28/)
  assert.match(await page.locator('.detail').innerText(), /Type check passed · Blood 0\.0\.28/)
  await page.goto(base + '/search?q=csv')
  await page.click('#filter-trigger')
  await page.selectOption('#verifiedFor', '0.0.25')
  await page.click('#filter-apply')
  await page.waitForURL(/verifiedFor=0.0.25/)
  const csv = page.locator('a.package[href="/package/csv?version=v0.0.25"]')
  await csv.waitFor()
  assert.match(await csv.textContent(), /v0\.0\.25/)
  await csv.click()
  await page.waitForURL(/package\/csv\?version=v0\.0\.25/)
  assert.match(await page.locator('.detail').innerText(), /Type check passed/)
  await page.goBack()
  await page.waitForSelector('#filter-trigger')
  assert.equal(await page.inputValue('#verifiedFor'), '0.0.25')
  await page.goto(base + '/search?verifiedFor=99.0.0')
  assert.match(await page.locator('.empty').innerText(), /No matching packages/)
  await page.goto(base + '/search?kind=example')
  const example = page.locator('a.package').first()
  await example.waitFor()
  assert.match(await example.textContent(), /example/)
  await example.click()
  await page.locator('.detail h1').waitFor()

  await page.goto(base + '/search')
  assert.equal(await page.inputValue('#verifiedFor'), '')
  await page.click('#filter-trigger')
  await page.click('.check-info summary')
  assert.match(await page.innerText('.check-info p'), /Runtime behavior is untested/)
  await page.selectOption('#verifiedFor', '0.0.25')
  await page.check('#remember-version')
  await page.click('#filter-apply')
  await page.waitForURL(/verifiedFor=0.0.25/)
  await page.goto(base + '/search')
  await page.waitForURL(/verifiedFor=0.0.25/)
  await page.click('#filter-trigger')
  assert.ok(await page.isChecked('#remember-version'))
  await page.click('#filter-reset')
  assert.equal(await page.inputValue('#verifiedFor'), '')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.filter-dialog', { state: 'hidden' })
  assert.equal(await page.inputValue('#verifiedFor'), '0.0.25')

  await page.goto(base + '/search?q=csv&includeThirdParty=false')
  assert.equal(await page.inputValue('#verifiedFor'), '')
  await page.goto(base + '/search?q=csv&includeThirdParty=false&verifiedFor=0.0.25')
  assert.equal(await page.locator('.filter-chip').count(), 2)
  await page.click('[data-remove="includeThirdParty"]')
  await page.waitForURL(url => !url.searchParams.has('includeThirdParty'))
  assert.equal(await page.locator('.filter-chip').count(), 1)
  await page.click('[data-remove="all"]')
  await page.waitForURL(base + '/search?q=csv')
  assert.equal(await page.evaluate(() => localStorage.getItem('blood-bank.verifiedFor')), null)
}
