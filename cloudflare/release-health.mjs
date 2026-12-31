// Read the image's own file through the same Durable Object as public requests.
// A pre-fingerprint image returns 404. Other origin errors are inconclusive.
export async function releaseHealth(origin, env) {
  const response = await origin(new Request('https://blood-bank.org/release.txt'))
  const body = await response.text()
  const valid = value => /^[0-9a-f]{40}$/.test(value)
  const image = response.status === 404 ? 'missing' : body.trim()
  const worker = env.RELEASE_SHA
  const known = valid(worker) && (response.status === 404 || (response.status === 200 && valid(image)))
  const headers = { 'Cache-Control': 'no-store' }
  if (!known) return new Response('Release unavailable', { status: 503, headers })
  return Response.json({ worker, image, version: env.VERSION.id }, {
    status: worker === image ? 200 : 409, headers,
  })
}
