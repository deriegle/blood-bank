// Run against the local catalog. The resulting JPEGs ship with the other web assets.
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const base = process.env.BANK_URL || 'http://127.0.0.1:4173'
// Keep the launch videos' own posters on the detail pages.
const artwork = {
  bloodpdf: '/bloodpdf-brand.jpg', // https://x.com/ashnwor/status/2138834099657748636
  'llama.blood': '/llama.blood-brand.png',
  retina: '/retina-brand.jpg', // https://x.com/BenGFly_/status/2135835819906924793
  'blood-browser': '/blood-browser-brand.png', // https://bloodbrowser.context.dev/brand/og.png
  bloodshot: '/bloodshot-brand.jpg', // https://x.com/kitlangton/status/2136585473699258802
}
const frames = { bleed: 45, blooddb: 6, 'blood-hex': 22 }
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await page.goto(new URL('/projects', base).href)
  const paths = await page.locator('.project-row .project-info').evaluateAll(links => links.map(a => a.pathname))
  if (!paths.length) throw Error('No projects found')
  await mkdir('web/og', { recursive: true })
  for (const path of paths) {
    const slug = path.split('/').at(-1)
    if (!/^[a-z0-9.-]+$/.test(slug)) throw Error(path)
    await page.goto(new URL(path, base).href)
    const project = await page.locator('.project-detail').evaluate(article => {
      const media = article.querySelector('.launch-media')
      return {
        name: article.querySelector('h1').textContent,
        category: article.querySelector('small').textContent,
        icon: article.querySelector('.tile svg path').getAttribute('d'),
        poster: media?.poster || media?.src,
        video: media?.src,
      }
    })
    if (artwork[slug]) project.poster = artwork[slug]
    if (await page.locator('.project-post').count() && !project.poster) {
      throw Error('Missing launch artwork for ' + slug)
    }
    await page.setContent(`<!doctype html><style>
      @font-face {font-family:Inter;src:url(/inter.woff2);font-weight:100 900}
      body {margin:0;height:100vh;background:radial-gradient(circle at 78% 50%,#382122,#111113 50%,#0e0e10);
        color:white;font:650 39px Inter;letter-spacing:-.05em}
      header,footer,section {position:absolute;left:76px}
      header,p {display:flex;align-items:center;gap:16px}
      header {top:74px}
      footer {top:510px;font:500 28px Inter;letter-spacing:-.03em;color:#bbb}
      section {top:50%;transform:translateY(-50%);width:485px}
      h1 {margin:0 0 0 -5px;font:750 112px/.99 Inter;letter-spacing:-.075em;text-wrap:balance}
      p {margin:26px 0 0;color:#ff5250;font:600 36px Inter;letter-spacing:-.04em;gap:12px}
      figure {position:absolute;left:618px;top:46px;width:534px;height:534px;margin:0;
        display:grid;place-items:center;border-radius:50%;border:2px dashed #ffffff35}
      figure:before {content:"";position:absolute;inset:13px;border-radius:50%;
        background:repeating-conic-gradient(#ffffff40 0deg .4deg,transparent .4deg 5deg);
        mask:radial-gradient(closest-side,transparent 96%,black 96%)}
      figure img,video {width:510px;position:absolute}
      .demo {width:560px;border:2px solid #ffffff35;border-radius:20px;overflow:hidden;
        box-shadow:0 28px 58px #000a;transform:rotate(-4deg)}
    </style>
    <header><img width="46" src="/logo.svg">Blood Bank</header>
    <section><h1></h1><p><svg width="40" height="40" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path/></svg></p></section>
    <footer>blood-bank.org</footer><figure></figure>`)
    await page.evaluate(async ({ project, time }) => {
      const title = document.querySelector('h1')
      title.textContent = project.name
      document.querySelector('path').setAttribute('d', project.icon)
      document.querySelector('p').append(project.category)
      await document.fonts.ready
      for (let size = 112; title.scrollWidth > title.clientWidth || title.offsetHeight > 200; size -= 2) {
        if (size < 48) throw Error('Title too long: ' + project.name)
        title.style.fontSize = size + 'px'
      }
      const figure = document.querySelector('figure')
      if (time) {
        // A blob allows seeking even when the local server serves files in full.
        const video = figure.appendChild(document.createElement('video'))
        video.className = 'demo'
        video.src = URL.createObjectURL(await (await fetch(project.video)).blob())
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(Error(project.video)), 10000)
          const ready = (_, frame) => {
            if (Math.abs(frame.mediaTime - time) > 0.2) return video.requestVideoFrameCallback(ready)
            clearTimeout(timeout)
            resolve()
          }
          video.requestVideoFrameCallback(ready)
          video.onerror = () => reject(Error(project.video))
          video.currentTime = time
        })
      } else {
        const image = figure.appendChild(new Image())
        if (project.poster) image.className = 'demo'
        image.src = project.poster || '/spin/rotor.webp'
        await image.decode()
      }
      await Promise.all(Array.from(document.images, img => img.decode()))
    }, { project, time: frames[slug] })
    await page.screenshot({ path: `web/og/${slug}.jpg`, quality: 93 })
  }
} finally {
  await browser.close()
}
