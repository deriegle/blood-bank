import { projects } from './submissions.mjs'
import { DurableObject } from 'cloudflare:workers'

export class BankOrigin extends DurableObject {
  async connect() {
    const container = this.ctx.container
    if (!container.running) {
      container.start({ image: container.images.bank, instance: 'lite', enableInternet: false })
    }
    await container.setInactivityTimeout(300_000)
    const port = container.getTcpPort(8080)
    // Probe readiness without replaying user requests, especially project submissions.
    for (let attempt = 0; attempt < 80; attempt++) {
      try {
        const probe = await port.fetch('http://container/api/discovery', {
          signal: AbortSignal.timeout(1000),
        })
        await probe.arrayBuffer()
        if (probe.ok) return
      } catch {
        // The Blood server is still loading the snapshot.
      }
      await scheduler.wait(200)
    }
    throw Error('Blood server did not start')
  }

  async fetch(request) {
    if (!this.ctx.container.running || !this.ready) {
      this.ready = this.connect()
    }
    try {
      await this.ready
      const port = this.ctx.container.getTcpPort(8080)
      const url = new URL(request.url)
      url.protocol = 'http:'
      url.host = 'container'
      const forwarded = new Request(url, request)
      forwarded.headers.delete('host')
      return await port.fetch(forwarded)
    } catch {
      this.ready = undefined
      console.error('Blood origin unavailable')
      return new Response('Package index unavailable', { status: 503, headers: { 'Retry-After': '5' } })
    }
  }
}

export default {
  async fetch(request, env, ctx) {
    // A release gets a fresh snapshot even when the last version is still running.
    const origin = req => env.BANK.getByName(env.VERSION.id).fetch(req)
    if (request.method === 'GET' && new URL(request.url).pathname === '/__release' && env.RELEASE_SHA) {
      const result = await origin(request)
      const response = new Response(result.body, result)
      response.headers.set('X-Bank-Commit', env.RELEASE_SHA)
      response.headers.set('X-Bank-Version', env.VERSION.id)
      response.headers.set('Cache-Control', 'no-store')
      return response
    }
    if (new URL(request.url).pathname.startsWith('/api/v1/projects') ||
        request.headers.has('X-Bank-Storage') || request.headers.has('X-Turnstile-Token')) {
      return projects(request, env, origin, ctx)
    }
    return origin(request)
  },
}
