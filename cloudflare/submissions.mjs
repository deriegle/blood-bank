const path = '/api/v1/projects'
const json = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const unavailable = () => json(503, { error: 'Project submissions are temporarily unavailable.' })
const rejected = () => json(403, { error: 'Verification failed. Please try again.' })

function configured(env, hostname) {
  if (!env.SUBMISSIONS || !env.PROJECT_LIMIT || !env.TURNSTILE_SECRET || !env.TURNSTILE_SITE_KEY) return false
  if (env.PROJECT_MODE === 'local') {
    return ['localhost', '127.0.0.1', '[::1]'].includes(hostname) &&
      env.TURNSTILE_SITE_KEY === '1x00000000000000000000AA' &&
      env.TURNSTILE_SECRET === '1x0000000000000000000000000000000AA'
  }
  return env.PROJECT_MODE === 'live' && hostname === env.PROJECT_HOSTNAME &&
    !/^[123]x000000/.test(env.TURNSTILE_SITE_KEY) && !/^[123]x000000/.test(env.TURNSTILE_SECRET)
}

// Keep the widget token out of the Blood container and the secret out of the browser.
async function verify(env, token, send) {
  if (!token || token.length > 2048) return false
  if (env.PROJECT_MODE === 'local' && token !== 'XXXX.DUMMY.TOKEN.XXXX') return false
  const response = await send('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST', body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token }),
    signal: AbortSignal.timeout(8000), redirect: 'manual',
  })
  if (!response.ok) throw new Error('Verification service unavailable')
  const result = await response.json()
  return result.success === true && (env.PROJECT_MODE === 'local' ||
    (result.hostname === env.PROJECT_HOSTNAME && result.action === 'suggest_project'))
}

// Keep user text inside a single literal block, with one line per field.
function literal(value) {
  return value.replace(/`/g, "'").replace(/\p{Bidi_Control}/gu, '').replace(/\s+/gu, ' ')
}

async function notifyDiscord(webhook, { name, description }, send) {
  try {
    // Discord can silently discard a message unless we request confirmation.
    const endpoint = new URL(webhook.trim())
    endpoint.searchParams.set('wait', 'true')
    const response = await send(endpoint.href, {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(5000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: ['New project submission', '```', 'Name: ' + literal(name),
          'Description: ' + literal(description), '```'].join('\n'),
        flags: 4, // SUPPRESS_EMBEDS
        allowed_mentions: { parse: [] },
      }),
    })
    const result = await response.json().catch(() => null)
    if (response.ok && result?.id) {
      console.info('Discord project notification confirmed')
    } else {
      const code = Number.isInteger(result?.code) ? result.code : 'unknown'
      console.warn('Discord project notification failed', response.status, code)
    }
  } catch (error) {
    // Fetch errors may contain the webhook token.
    console.warn('Discord project notification failed', error.name === 'TimeoutError' ? 'timeout' : 'request error')
  }
}

export async function projects(request, env, origin, ctx, send = fetch) {
  const { pathname, hostname } = new URL(request.url)
  const token = request.headers.get('X-Turnstile-Token')
  const forwarded = new Request(request)
  forwarded.headers.delete('X-Turnstile-Token')
  forwarded.headers.delete('X-Bank-Storage')
  const config = pathname === path + '/config' && request.method === 'GET'
  if (!config && !(pathname === path && request.method === 'POST')) return origin(forwarded)
  if (!env.PROJECT_MODE && !env.SUBMISSIONS) return origin(forwarded)
  if (!configured(env, hostname)) return unavailable()
  if (config) return json(200, { mode: env.PROJECT_MODE, siteKey: env.TURNSTILE_SITE_KEY })

  try {
    const key = request.headers.get('CF-Connecting-IP') || 'local'
    const { success } = await env.PROJECT_LIMIT.limit({ key })
    if (!success) return json(429, { error: 'Too many suggestions. Try again in a minute.' })
    if (!await verify(env, token, send)) return rejected()
    forwarded.headers.set('X-Bank-Storage', 'd1')
    const validation = await origin(forwarded)
    if (validation.status >= 400 && validation.status < 500) return validation
    if (validation.status !== 200) return unavailable()
    const { submission } = await validation.json()
    const result = await env.SUBMISSIONS.prepare(
      "INSERT INTO project_submissions (name, url, description) VALUES (?, ?, ?) " +
      "ON CONFLICT(url) WHERE status = 'pending' DO NOTHING"
    ).bind(submission.name, submission.url, submission.description).run()
    if (!result.success) return unavailable()
    if (result.meta.changes > 0 && env.DISCORD_WEBHOOK_URL) {
      ctx.waitUntil(notifyDiscord(env.DISCORD_WEBHOOK_URL, submission, send))
    }
    return json(202, { accepted: true, stored: true })
  } catch {
    // Provider errors can contain user data. Never log request bodies or tokens.
    return unavailable()
  }
}
