// Render Blood's local HTML files in one browser session.
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  for (let i = 2; i < process.argv.length; i += 2) {
    await page.goto(pathToFileURL(process.argv[i]).href)
    await page.evaluate(async () => {
      const title = document.querySelector('h1')
      await document.fonts.ready
      for (let size = 110; title.scrollWidth > title.clientWidth || title.offsetHeight > 200; size -= 2) {
        if (size < 48) throw Error('Title too long: ' + title.textContent)
        title.style.fontSize = size + 'px'
      }
      await Promise.all(Array.from(document.images, img => img.decode()))
      const video = document.querySelector('video[data-frame]')
      if (!video) return
      const time = Number(video.dataset.frame)
      video.src = video.dataset.src
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(Error('Frame timeout: ' + title.textContent)), 10000)
        const ready = (_, frame) => {
          if (Math.abs(frame.mediaTime - time) > 0.2) return video.requestVideoFrameCallback(ready)
          clearTimeout(timeout)
          resolve()
        }
        video.requestVideoFrameCallback(ready)
        video.onerror = () => reject(Error(video.error.message + ': ' + title.textContent))
        video.currentTime = time
      })
    })
    await page.screenshot({ path: process.argv[i + 1], quality: 93 })
  }
} finally {
  await browser.close()
}
