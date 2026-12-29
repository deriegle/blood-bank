// Pass an optional fourth argument for the component server. All builds get identical compression and network settings.
import http from 'node:http'
import { brotliCompressSync } from 'node:zlib'
import { chromium } from 'playwright'
import { once } from 'node:events'
import assert from 'node:assert/strict'

const ports = { vanilla: Number(process.argv[2] || 4194), htmx: Number(process.argv[3] || 4197) }
const rounds = Number(process.argv[4] || 3)
if (process.argv[5]) ports.components = Number(process.argv[5])
const builds = Object.keys(ports)
const rows = []
const browser = await chromium.launch({ channel: 'chrome' })
async function trial(build, mobile, route) {
  const proxy = http.createServer(async (req, res) => {
    try {
      const headers = Object.fromEntries(Object.entries(req.headers).filter(([key]) => key.startsWith('hx-')))
      const response = await fetch('http://127.0.0.1:' + ports[build] + req.url, { headers })
      const mime = response.headers.get('content-type')
      const raw = Buffer.from(await response.arrayBuffer())
      const body = /text|json|javascript|svg/.test(mime) ? brotliCompressSync(raw, {params:{1:5}}) : raw
      res.writeHead(response.status, { 'Content-Type': mime, 'Cache-Control': 'no-cache',
        'Content-Length': body.length, 'Content-Encoding': body === raw ? 'identity' : 'br' })
      res.end(body)
    } catch (error) { console.error(error.message, error.cause?.message); res.writeHead(502).end() }
  })
  proxy.listen(0, '127.0.0.1')
  await once(proxy, 'listening')
  const base = 'http://127.0.0.1:' + proxy.address().port
  const page = await browser.newPage(mobile
    ? { viewport: {width:390,height:844}, isMobile:true, deviceScaleFactor:3, hasTouch:true }
    : { viewport: {width:1440,height:900} })
  const cdp = await page.context().newCDPSession(page)
  try {
    if (mobile) {
      await cdp.send('Network.enable')
      await cdp.send('Emulation.setCPUThrottlingRate', {rate:4})
      await cdp.send('Network.emulateNetworkConditions', {offline:false, latency:150, downloadThroughput:200000, uploadThroughput:93750})
    }
    await page.addInitScript(() => {
      window.metrics = { cls:0 }
      for (const type of ['largest-contentful-paint','layout-shift']) {
        new PerformanceObserver(list => {
          for (const e of list.getEntries()) {
            if (type === 'layout-shift' && !e.hadRecentInput) metrics.cls += e.value
            if (type === 'largest-contentful-paint') metrics.lcp = Math.round(e.startTime)
          }
        }).observe({type, buffered:true})
      }
      const observe = new MutationObserver(() => {
        if (!metrics.content && document.querySelector('#featured a, .package')) {
          metrics.content = Math.round(performance.now())
        }
        if (!metrics.scene && document.querySelector('#rotor.ready canvas')) metrics.scene = Math.round(performance.now())
      })
      observe.observe(document, {subtree:true,childList:true,attributes:true})
    })
    const url = base + (build === 'vanilla' ? '/#' : '') + route
    await page.goto(url, {waitUntil:'domcontentloaded'})
    await page.waitForFunction(home => metrics.content && (!home || metrics.scene),route === '/')
    await page.waitForTimeout(route === '/' ? 2000 : 400)
    const row = await page.evaluate(() => ({
      ...metrics,
      fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0].startTime),
      kb: Math.round(performance.getEntries().reduce((sum,e) => sum + (e.encodedBodySize || 0),0)/1024)
    }))
    if (route === '/search') {
      const step = async (trigger, ready) => {
        await page.evaluate(trigger)
        await page.waitForFunction(ready)
        return page.evaluate(() => performance.getEntriesByType('measure').at(-1).duration)
      }
      // Time from the action to the first animation frame with matching DOM.
      await page.evaluate(() => {
        window.timeAction = (act, ready) => {
          window.done = false
          performance.mark('begin')
          act()
          requestAnimationFrame(function check() {
            if (!ready()) return requestAnimationFrame(check)
            performance.measure('update', 'begin')
            window.done = true
          })
        }
      })
      row.page2 = Math.round(await step(() => timeAction(() => document.querySelector('.next').click(),
        () => document.querySelector('.pages')?.textContent.includes('Page 2 ')), () => window.done))
      row.search = Math.round(await step(() => timeAction(() => {
        document.querySelector('#search').value = 'redis'
        document.querySelector('form').requestSubmit()
      }, () => document.querySelector('.package h3')?.textContent.startsWith('redis')), () => window.done))
      row.detail = Math.round(await step(() => timeAction(() => document.querySelector('.package').click(),
        () => document.querySelector('#version')), () => window.done))
      await page.evaluate(() => performance.clearResourceTimings())
      row.projects = Math.round(await step(() => timeAction(() => document.querySelector('nav a[href$="/projects"]').click(),
        () => document.querySelector('.project-card')), () => window.done))
      assert.equal(await page.locator('.project-card').count(), 6)
      row.projectsRequests = await page.evaluate(() => performance.getEntriesByType('resource')
        .filter(r => new URL(r.name).pathname === '/projects').length)
      row.packages = Math.round(await step(() => timeAction(() => document.querySelector('nav a[href$="/search"]').click(),
        () => document.querySelector('#category')), () => window.done))
      row.home = Math.round(await step(() => timeAction(() => document.querySelector('.brand').click(),
        () => document.querySelector('#rotor')), () => window.done))
    }
    const group = [mobile ? 'mobile' : 'desktop', route, build].join(' ')
    console.log(group, JSON.stringify(row))
    rows.push({ group, row })
  } finally {
    await page.close()
    proxy.close()
  }
}
try {
  for (let i=0;i<rounds;i++) for (const mobile of [false,true]) for (const route of ['/search','/']) {
    for (let j=0;j<builds.length;j++) await trial(builds[(i+j) % builds.length],mobile,route)
  }
  for (const group of new Set(rows.map(x => x.group))) {
    const data = rows.filter(x => x.group === group).map(x => x.row)
    console.log('median', group, JSON.stringify(Object.fromEntries(Object.keys(data[0]).map(key =>
      [key,data.map(row => row[key]).sort((a,b) => a-b)[Math.floor(rounds/2)]]))))
  }
} finally { await browser.close() }
