import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { verifySearch } from './search.mjs'

const copyButton = 'button[data-copy]'
const resize = async (page, width) => {
  await page.setViewportSize({ width, height: 840 })
  await page.evaluate(() => document.fonts.ready)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), page.url() + " at " + width)
}

// Hosted Linux runners have no GPU. Exercise the site's Canvas fallback there.
const browser = await chromium.launch({
  args: process.env.GITHUB_ACTIONS === 'true' ? ['--disable-webgl'] : [],
})
const base = process.env.BANK_URL || 'http://127.0.0.1:4173'
const errors = []
try {
  const page = await browser.newPage({ permissions: ['clipboard-read', 'clipboard-write'] })
  page.setDefaultTimeout(4000)
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  page.on('requestfailed', request => {
    if (request.resourceType() === 'script') console.warn(request.url(), request.failure()?.errorText)
  })

  page.on('response', (response) => {
    if (!response.ok() && response.status() !== 304) errors.push(response.url())
  })
  const url = new URL('/', base).href
  const origin = 'https://blood-bank.org'
  const robots = await page.request.get(url + 'robots.txt')
  assert.match(robots.headers()['content-type'], /^text\/plain/)
  assert.ok((await robots.text()).includes('Sitemap: ' + origin + '/sitemap.xml'))
  const guide = await page.request.get(url + 'llms.txt')
  assert.equal(guide.status(), 200)
  assert.match(guide.headers()['content-type'], /^text\/plain/)
  const markdown = await guide.text()
  assert.ok(markdown.startsWith('# Blood Bank\n'))
  for (const path of ['/SKILL.md', '/api/discovery']) {
    assert.ok(markdown.includes('](' + origin + path + ')'))
  }
  const sitemap = await page.request.get(url + 'sitemap.xml')
  assert.match(sitemap.headers()['content-type'], /^application\/xml/)
  const locations = await page.evaluate(xml => {
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    return Array.from(doc.querySelectorAll('urlset > url > loc'), loc => loc.textContent)
  }, await sitemap.text())
  assert.equal(new Set(locations).size, locations.length)
  assert.ok(locations.every(loc => loc.startsWith(origin + '/') && !loc.includes('?')))
  for (const path of ['/', '/search', '/authors', '/projects', '/projects/bleed', '/projects/bloodpdf', '/package/redis']) {
    assert.ok(locations.includes(origin + path))
  }
  const checkMetadata = async (tab, path) => {
    assert.equal(await tab.locator('head link[rel=canonical]').getAttribute('href'), origin + path)
    assert.equal(await tab.locator('head meta[property="og:url"]').getAttribute('content'), origin + path)
    assert.equal(await tab.locator('head meta[property="og:title"]').getAttribute('content'), await tab.title())
    assert.equal(await tab.locator('head meta[name=robots]').count(), 0)
  }
  const link = (id) => page.locator('a[href*="/package/' + id + '"]').first()
  const check = page.locator('#includeThirdParty')
  const search = page.locator('#search')
  const version = page.locator('#version')
  // Delay 3D startup to check that search, picks and the poster are already available.
  if (process.env.GITHUB_ACTIONS === 'true') {
    await page.addInitScript(() => Object.defineProperty(window, 'OffscreenCanvas', { value: undefined }))
  }
  // Force a late font swap at the width where the intro used to gain a line.
  await page.setViewportSize({ width: 390, height: 844 })
  const font = Promise.withResolvers()
  await page.route('**/inter.woff2', async route => {
    await font.promise
    await route.continue()
  })
  const positions = () => page.evaluate(() =>
    ['.intro form', '.instrument', '.controls'].map(selector =>
      document.querySelector(selector).getBoundingClientRect().top))
  const scene = Promise.withResolvers()
  await page.route('**/spin/app.js', async route => {
    await scene.promise
    await route.continue()
  })
  const navigation = page.goto(url)
  try {
    await page.waitForSelector('#featured a')
    await page.locator('#rotor-poster').evaluate(img => img.decode())
    assert.ok(await page.locator('#rotor-poster').isVisible())
    assert.ok(await search.isEditable())
    const before = await positions()
    font.resolve()
    await page.evaluate(() => document.fonts.ready)
    assert.deepEqual(await positions(), before, 'Inter moved the search or centrifuge')
    assert.equal(await page.locator('#rotor canvas').count(), 0)
  } finally {
    font.resolve()
    scene.resolve()
    await navigation
  }
  await resize(page, 1280)
  assert.ok(await page.locator('footer').isVisible())
  await page.waitForSelector(copyButton)
  await page.waitForSelector('#featured a')
  await page.locator('#rotor.ready canvas').waitFor({ timeout: 12000 })
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#rotor-poster')).opacity === '0')
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).colorScheme), 'dark')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const result = page.locator('#result')
  await page.waitForSelector('#spin:enabled')
  const rotor = page.locator('#rotor')
  const initial = await rotor.getAttribute('aria-valuenow')
  await rotor.press('ArrowRight')
  assert.notEqual(await rotor.getAttribute('aria-valuenow'), initial)

  // Exercise the last position even when the API's final page has fewer than eight items.
  await page.evaluate(() => { Math.random = () => 0.99999999 })
  for (const include of [false, true]) {
    await page.locator('#third').setChecked(include)
    await page.waitForSelector('#spin:enabled')
    const query = new URL('/api/v1/search?sort=az&per_page=8&includeThirdParty=' + include, base)
    const { total_pages } = await (await page.request.get(query.href)).json()
    query.searchParams.set('page', total_pages)
    const last = (await (await page.request.get(query.href)).json()).items.at(-1)
    if (!include) assert.ok(last.official)
    await page.click('#spin:enabled')
    await page.waitForSelector('#spin:enabled')
    assert.equal(await result.getAttribute('href'), url + 'package/' + encodeURIComponent(last.id))
  }
  const selected = await result.getAttribute('href')
  const repo = (await result.textContent()).split(' · ')[1].split(' / ')[0]
  await result.click()
  const heart = page.locator('.star-repo')
  await heart.locator('img[src="/heart.png"]').waitFor()
  assert.equal(await heart.getAttribute('href'), 'https://github.com/' + repo)
  assert.equal(await heart.getAttribute('target'), '_blank')
  await page.goBack()
  await page.waitForSelector('#rotor canvas')
  assert.equal(await result.getAttribute('href'), selected)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.click('#spin')
  await page.locator('#field:not([hidden])').waitFor({ timeout: 12000 })
  await page.click('#spin')
  await page.locator('#field[hidden]').waitFor({ state: 'attached' })
  assert.ok(await page.locator('a[href^="https://blood-lang.org"]').count())
  assert.ok((await page.locator('a[href*="/package/"]').count()) >= 3)
  assert.equal(await page.locator('a[href*="/package/gh-1511881673-23fe1c9bc122fc43"]').count(), 0)
  await page.locator(copyButton).first().click()
  assert.ok(
    (await page.evaluate(() => navigator.clipboard.readText())).includes(base + '/SKILL.md'),
  )
  for (const width of [320, 390, 768, 1024, 1440]) await resize(page, width)

  assert.equal(await page.locator('#count, #pool, .instrument-label, #gauge').count(), 0)
  await search.fill('redis')
  assert.equal(page.url(), url)
  await search.press('Enter')
  await page.waitForURL(/\/search\?.*q=redis/)
  await link('redis').waitFor()
  assert.equal(await page.locator('a[href="/activity"], main a[href="/authors"]').count(), 0)
  assert.equal(await check.isChecked(), true)
  await page.reload()
  await link('redis').waitFor()
  await resize(page, 390)
  await link('redis').click()
  await version.waitFor()
  await version.selectOption('v0.0.24')
  await page.waitForURL(/version=v0\.0\.24/)
  await page.reload()
  await version.waitFor()
  assert.equal(await version.inputValue(), 'v0.0.24')
  assert.match(await page.locator('body').innerText(), /blood pkg add redis/)
  await page.locator(copyButton).first().click()
  const installation = await page.evaluate(() => navigator.clipboard.readText())
  assert.ok(
    installation.includes('v0.0.24') && installation.includes('blood pkg add redis'),
  )
  const agent = page.getByRole('tab', { name: 'Agent', exact: true })
  const terminal = page.getByRole('tab', { name: 'Terminal' })
  assert.equal(await agent.getAttribute('aria-selected'), 'true')
  assert.equal(await page.locator(copyButton).count(), 1)
  await terminal.click()
  assert.equal(await page.locator('#install-panel code').textContent(), 'blood pkg add redis')
  await page.locator(copyButton).click()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'blood pkg add redis')
  await terminal.press('ArrowLeft')
  assert.equal(await agent.getAttribute('aria-selected'), 'true')
  assert.equal(await page.locator('#install-panel code').textContent(), installation)
  for (const width of [320, 768, 1360]) await resize(page, width)
  await page.goto(url + '#/search?q=eventemitter')
  await page.waitForURL(url + 'search?q=eventemitter')
  await page.locator('#filter-trigger').waitFor()
  assert.ok(await check.isChecked())
  await link('gh-1511881673-23fe1c9bc122fc43').waitFor()
  await page.goto(url + 'search')
  await page.locator('a[rel="next"],a.next').first().click()
  await page.waitForURL(/page=2/)
  await page.waitForSelector('a[href*="/package/"]')
  assert.equal(await page.locator('a[href*="/skill"]').count(), 0)
  await page.locator('.brand').click()
  await page.locator('main a[href="/SKILL.md"]').waitFor()
  assert.equal(await page.locator('a[href*="/skill"]').count(), 0)
  await page.goto(url + '#/skill')
  await page.waitForURL(url)
  await page.waitForFunction(() => document.querySelector('#agent-title').getBoundingClientRect().top < innerHeight)
  await page.locator('#featured a').first().waitFor()
  // A desktop app stays addressable without occupying default library results.
  const appSearch = url + 'api/v1/search?q=wigglet'
  const appResults = await (await page.request.get(appSearch+'&kind=application')).json()
  const app = appResults.items.find(r => r.repo === 'overjt/Wigglet')
  assert.ok(app)
  assert.ok(!(await (await page.request.get(appSearch)).json()).items.some(r => r.id === app.id))
  assert.equal((await page.request.get(url+'package/'+app.id)).status(),200)
  await search.fill('fourad')
  await search.press('Enter')
  const match = page.locator('a.package').filter({ hasText: 'tombell/4ad-blood' }).first()
  await match.waitFor()
  assert.equal(await match.locator('.origin').innerText(), 'Third-party')
  await page.click('#filter-trigger')
  await check.uncheck()
  await page.click('#filter-apply')
  await page.waitForURL(/includeThirdParty=false/)
  await page.locator('.empty').filter({ hasText: 'No results' }).waitFor()
  await page.click('#filter-trigger')
  await check.check()
  await page.click('#filter-apply')
  await match.click()
  await page.locator('.detail a[href*="/blob/HEAD/"]').waitFor()
  assert.equal(await heart.getAttribute('href'), 'https://github.com/tombell/4ad-blood')
  assert.equal(await page.locator('#install-panel').count(), 0)
  await resize(page, 320)
  const publisher = page.locator('.detail .owner')
  assert.equal(await publisher.textContent(), '@tombell')
  await publisher.click()
  await page.waitForURL(url + 'search?author=tombell')
  await page.getByRole('heading', { name: '@tombell', exact: true }).waitFor()
  assert.ok(await page.locator('.byline').count())
  for (const line of await page.locator('.byline').allTextContents())
    assert.ok(line.toLowerCase().includes('tombell/'))
  await page.goto(url + 'authors')
  const author = page.locator('a.author').first()
  await author.waitFor()
  assert.equal(await page.locator('main a[href="/search"], main a[href="/activity"]').count(), 0)
  const owner = (await author.locator('h3').textContent()).slice(1)
  const count = parseInt(await author.locator('small').textContent(), 10)
  await author.click()
  await page.locator('.byline').first().waitFor()
  assert.equal(await page.locator('main h1').textContent(), '@' + owner)
  assert.equal(parseInt(await page.locator('main h2').textContent(), 10), count)
  await page.locator('.next').click()
  await page.waitForURL(/page=2/)
  await page.reload()
  await page.locator('.byline').first().waitFor()
  for (const line of await page.locator('.byline').allTextContents())
    assert.ok(line.toLowerCase().includes(owner.toLowerCase() + '/'))
  await resize(page, 1440)
  assert.ok(await page.locator('#category').evaluate(el => {
    const style = getComputedStyle(el)
    return style.appearance === 'none' && parseFloat(style.paddingRight) >= 32 && style.backgroundImage !== 'none'
  }))
  assert.equal(await page.locator('main a[href="/authors"]').count(), 0)
  await page.locator('footer a[href="/authors"]').click()
  await page.selectOption('#author-sort', 'az')
  await page.waitForURL(/sort=az/)
  await search.fill(owner)
  await search.press('Enter')
  await page.waitForURL(/q=.+sort=az/)
  await page.getByRole('heading', {name: '@' + owner, exact: true}).waitFor()
  const discovery = await (await page.request.get(base + '/api/discovery')).json()
  assert.ok(discovery.endpoints.search.parameters.author)
  assert.ok(!discovery.endpoints.census && !discovery.endpoints.authors)
  await page.locator('nav a[href="/projects"]').click()
  await page.locator('.project-card').first().waitFor()
  const cards = page.locator('.project-card')
  assert.equal(await cards.count(), 17)
  for (const [name, url] of Object.entries({
    Bloodpdf: 'https://ilyasakin.dev/bloodpdf/',
    Dracua: 'https://github.com/georgesamuelson/dracua',
    Transfuse: 'https://github.com/s-kris/transfuse',
    Bleed: 'https://bleed.build/',
    Bloodwright: 'https://github.com/raihankhan-rk/bloodwright',
    Switchblade: 'https://anoma.ly/switchblade/',
    'Blood Hex': 'https://anoma.ly/hex/blood/',
    Deadswell: 'https://deadswell.com/?from=blood-bath.org',
    Bloodbath: 'https://bloodbath.saml.dev/',
    'blood-dav': 'https://blood-labs.github.io/blood-dav/',
    'Bloodshot Fusion': 'https://github.com/joshp123/bloodshot-fusion',
  })) {
    assert.equal(await cards.filter({ has: page.getByRole('heading', { name, exact: true }) }).getAttribute('href'), url)
  }
  const featured = page.locator('.spotlight')
  assert.deepEqual(await featured.locator('h3').allTextContents(), ['Bloodshot', 'Hex', 'Bleed'])
  for (const width of [320, 390, 768, 925, 1200, 1440]) {
    await resize(page, width)
    const tops = await featured.evaluateAll(items => items.map(item => item.getBoundingClientRect().top))
    assert.equal(new Set(tops).size, width <= 700 ? 3 : 1)
  }
  const source = page.getByLabel('Project origin')
  const query = page.getByLabel('Search all projects')
  await source.selectOption('official')
  assert.deepEqual(await page.locator('.project-card:visible h3').allTextContents(),
    ['Bleed', 'Blood Hex', 'Bloodshot', 'Switchblade'])
  await query.fill('Dracua')
  assert.equal(await page.locator('.project-card:visible').count(), 0)
  await page.getByText('Clear filters').click()
  await query.fill('desktop georgesamuelson')
  assert.deepEqual(await page.locator('.project-card:visible h3').allTextContents(), ['Dracua'])
  await page.locator('.project-row:visible .project-info').click()
  await page.waitForURL(url + 'projects/dracua')
  assert.equal(await page.locator('.visit').getAttribute('href'), 'https://github.com/georgesamuelson/dracua')
  await checkMetadata(page, '/projects/dracua')
  const titleTop = await page.locator('.project-detail h1').evaluate(el => el.getBoundingClientRect().top)
  await page.locator('nav a[href="/projects"]').click()
  await page.waitForSelector('.project-card')
  assert.equal(await page.locator('.projects h1').evaluate(el => el.getBoundingClientRect().top), titleTop)
  const form = page.locator('#project-submission')
  await form.locator('[name=name]').fill('Local test')
  await form.locator('[name=url]').fill('https://example.org/demo')
  await form.locator('[name=description]').fill('Local test only')
  await form.locator('button[type=submit]').click()
  await form.getByText(/Validated for this preview/).waitFor()
  const header = await page.locator('header').elementHandle()
  const layouts = new Map()
  for (const [route, ready] of [['/', '#rotor canvas'], ['/search', '#filter-trigger'],
    ['/projects', '.project-card'], ['/authors', '.author']]) {
    await page.locator('a[href="' + route + '"]').first().click()
    await page.locator(ready).first().waitFor()
    assert.ok(await header.evaluate(el => el.isConnected), 'Shared header on ' + route)
    for (const width of [320, 390, 768, 1024, 1440]) {
      await resize(page, width)
      for (const area of ['nav', 'footer']) {
        const repo = page.locator(area).getByRole('link', { name: /GitHub/ })
        assert.equal(await repo.getAttribute('href'), 'https://github.com/deriegle/blood-bank')
        assert.ok(await repo.isVisible(), area + ' repository link at ' + width)
      }
      const layout = await page.evaluate(() => {
        const rect = el => {
          const { x, y, width, height } = el.getBoundingClientRect()
          return [x, y, width, height]
        }
        return {
          header: [...document.querySelectorAll('header, nav, nav a, .brand img')].map(rect),
          widths: [...document.querySelectorAll('nav, main, footer')].map(el => rect(el)[2]),
        }
      })
      assert.equal(new Set(layout.widths).size, 1)
      if (route === '/') layouts.set(width, layout)
      else assert.deepEqual(layout, layouts.get(width), route + ' at ' + width)
    }
  }
  // Direct links serve content even when JavaScript cannot load.
  const plain = await browser.newPage({ javaScriptEnabled: false })
  await plain.goto(url + 'package/redis?version=v0.0.24')
  await checkMetadata(plain, '/package/redis')
  assert.equal(await plain.locator('meta[name="twitter:image"]').getAttribute('content'), origin + '/social.jpg')
  await plain.goto(url + 'projects/bleed')
  await checkMetadata(plain, '/projects/bleed')
  assert.equal(await plain.locator('meta[property="og:image"]').getAttribute('content'), origin + '/og/bleed.jpg')
  await plain.goto(url + 'search?q=redis')
  assert.equal(await plain.locator('meta[name=robots]').getAttribute('content'), 'noindex')
  assert.equal(await plain.locator('link[rel=canonical]').count(), 0)
  await plain.locator('.package[href="/package/redis"]').click()
  assert.equal(await plain.locator('.detail h1').textContent(), 'redis')
  await plain.getByRole('link', { name: '@anomalyco', exact: true }).click()
  assert.equal(await plain.locator('main h1').textContent(), '@anomalyco')
  assert.ok(await plain.locator('.byline').count() > 1)
  await plain.goto(url + 'projects')
  assert.equal(await plain.locator('.project-card').count(), 17)
  const links = await plain.locator('.project-row .project-info').evaluateAll(items => items.map(a => a.href))
  assert.equal(new Set(links).size, 17)
  const announcements = new Map([
    ['bloodpdf', 'ashnwor/status/2137454326553379095'],
    ['blooddb', 'kernveil/status/2135651888108310578'],
    ['llama.blood', 'heman10x/status/2136434933052908026'],
    ['retina', 'BenGFly_/status/2135835810184228875'],
    ['bloodwright', 'raihankhan_rk/status/2136919372174372968'],
    ['blood-native', 'erkamyaman_ng/status/2135994546345374146'],
    ['blood-browser', 'mynameisyahia/status/2136600291478798415'],
    ['bloodshot', 'kitlangton/status/2136585468942893119'],
    ['transfuse', '_skris/status/2137915490198814955'],
    ['bleed', 'ryanvogel/status/2137905928234029294'],
    ['switchblade', 'kitlangton/status/2137776063476601055'],
    ['blood-hex', 'kitlangton/status/2136945302687113225'],
    ['bloodbath', 'saml_dev/status/2137607451109421226'],
    ['deadswell', 'webdevcody/status/2138693628931256326'],
  ])
  for (const link of links) {
    assert.equal((await plain.goto(link)).status(), 200)
    const card = '/og/' + link.split('/').at(-1) + '.jpg'
    for (const tag of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
      assert.equal(await plain.locator(tag).getAttribute('content'), origin + card)
    }
    const preview = await plain.request.get(new URL(card, base).href)
    assert.equal(preview.status(), 200)
    assert.equal(preview.headers()['content-type'], 'image/jpeg')
    const post = plain.locator('.launch-source a')
    const announcement = announcements.get(link.split('/').at(-1))
    if (announcement) {
      assert.equal(await post.getAttribute('href'), 'https://x.com/' + announcement)
    } else {
      assert.equal(await post.count(), 0)
    }
    assert.ok((await plain.title()).includes(await plain.locator('h1').innerText()))
    const official = ['bleed', 'blood-hex', 'bloodshot', 'switchblade'].includes(link.split('/').at(-1))
    assert.equal(await plain.locator('.project-title h1 + .official').count(), official ? 1 : 0)
    assert.equal(await plain.locator('meta[name=description]').getAttribute('content'),
      await plain.locator('.project-detail p').innerText())
  }
  assert.equal((await plain.goto(url + 'projects/missing')).status(), 404)
  await plain.close()

  const launch = await browser.newPage()
  const post = launch.locator('.project-post')
  for (const [slug, author, message, poster] of [
    ['bloodpdf', 'ilyas akın', /bloodpdf compiles HTML.*npm i bloodpdf/s, '/bloodpdf.jpg'],
    ['blooddb', 'kernveil', /I built BloodDB.*Branch[.] Diff[.] Merge[.] Restore[.]/s, '/blooddb.jpg'],
    ['llama.blood', 'Hemant', /I built blood[.]cpp from scratch.*Apple Metal/s, '/llama.blood.jpg'],
    ['retina', 'BenGFly', /Meet Retina.*GPU path tracer/s, '/retina.jpg'],
    ['bloodwright', 'Raihan Khan', /I built Bloodwright.*Fully open source/s, '/bloodwright.jpg'],
    ['blood-native', 'erKam 🩸🦀', /Introducing Blood native.*@expo/s, '/blood-native.jpg'],
    ['blood-browser', 'Yahia Bakour', /We built a browser from scratch.*Fully open source/s, '/blood-browser.jpg'],
    ['bloodshot', 'Kit Langton', /^BLOODSHOT$/, '/bloodshot.jpg'],
    ['transfuse', 'Sai Krishna ⚡️ Superblog.ai', /Postman is 479 MB.*Meet Transfuse/s, '/transfuse.jpg'],
    ['bleed', 'vogel', /i made a design app/, '/bleed.jpg'],
    ['switchblade', 'Kit Langton', /cross-platform launcher.*dogfooded blood.*very open-source/s, '/switchblade.jpg'],
    ['blood-hex', 'Kit Langton', /Blood Hex beta/, '/blood-hex.jpg'],
    ['deadswell', 'WebDevCody', /I built a zombie game/, '/deadswell.jpg'],
    ['bloodbath', 'Sam Lewis', /I made BLOODBATH/, '/bloodbath-preview.jpg'],
  ]) {
    await launch.goto(url + 'projects/' + slug)
    assert.doesNotMatch(await post.innerText(), /Launch post/i)
    if (['bleed', 'switchblade', 'blood-hex'].includes(slug)) {
      assert.equal(await post.locator('blockquote a').getAttribute('href'), await launch.locator('.visit').getAttribute('href'))
    }
    if (slug === 'bloodpdf') {
      assert.equal(await launch.locator('.project-actions a').last().getAttribute('href'), 'https://github.com/ilyasakin/bloodpdf')
    }
    if (slug === 'bloodbath') {
      assert.equal(await post.getByRole('link', { name: '@blood_lang' }).getAttribute('href'), 'https://x.com/blood_lang')
    }
    assert.equal(await post.locator('strong').innerText(), author)
    assert.equal(await post.locator('iframe').count(), 0)
    assert.ok(await post.locator('img').evaluate(image => image.naturalWidth > 0))
    assert.match(await post.locator('blockquote').innerText(), message)
    assert.equal(await post.locator('video').getAttribute('poster'), poster)
    assert.equal(await post.locator('video').getAttribute('src'), '/' + slug + '.webm')
    for (const width of [320, 375, 1024, 1440]) {
      await resize(launch, width)
      assert.ok(await launch.locator('.visit').isVisible())
      assert.ok(await post.locator('video[controls]').isVisible())
    }
  }
  await launch.close()

  await page.goto(url + 'search')
  const original = await page.locator('header').elementHandle()
  const request = page.waitForRequest(r => r.headers()['hx-request'] === 'true' && r.url().includes('category=Databases'))
  await page.click('#filter-trigger')
  await page.selectOption('#category', 'Databases')
  await page.click('#filter-apply')
  const response = await (await request).response()
  assert.doesNotMatch(await response.text(), /<header>/)
  await page.waitForURL(/category=Databases/)
  assert.ok(await original.evaluate(el => el.isConnected))
  await page.goBack()
  await page.waitForFunction(() => document.querySelector('#category')?.value === '')
  await page.goForward()
  await page.waitForFunction(() => document.querySelector('#category')?.value === 'Databases')
  // Top-level navigation must never wait for a page fetch, even on the first tap.
  // Project verification config and the spinner's random selection still use the API.
  await page.goto(url + 'package/redis')
  const navigationRequests = []
  page.on('request', request => {
    const { pathname } = new URL(request.url())
    if (['/', '/projects', '/search'].includes(pathname)) navigationRequests.push(request.url())
  })
  await page.click('nav a[href="/projects"]')
  await page.waitForSelector('.project-card')
  assert.equal(await page.title(), 'Projects — Blood Bank')
  await checkMetadata(page, '/projects')
  await form.locator('[name=name]').fill('Unsaved draft')
  await page.click('nav a[href="/search"]')
  await page.locator('#filter-trigger').waitFor()
  await page.click('.brand')
  await page.waitForSelector('#rotor')
  await page.goBack()
  await page.locator('#filter-trigger').waitFor()
  await page.goBack()
  await form.waitFor()
  assert.equal(await form.locator('[name=name]').inputValue(), '')
  await page.goForward()
  await page.locator('#filter-trigger').waitFor()
  assert.equal(page.url(), url + 'search')
  assert.deepEqual(navigationRequests, [])
  assert.deepEqual(errors, [])
  await verifySearch(page, base)
  console.log('Website checks passed for five widths, search, pagination, revisions, install tabs and the skill.')
} finally {
  await browser.close()
}
