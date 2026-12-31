// Report only bounded numeric status codes. Never print requests, responses or exceptions.
export async function checkAccess(env, request = fetch) {
  const account = env.CLOUDFLARE_ACCOUNT_ID
  const token = env.CLOUDFLARE_API_TOKEN
  if (!/^[a-f0-9]{32}$/i.test(account ?? '')) return 'Check the Cloudflare account ID format.'
  if (!token || /\s/.test(token)) return 'Check the API token for missing data or whitespace.'
  const get = path => request('https://api.cloudflare.com/client/v4' + path, {
    headers: { Authorization: 'Bearer ' + token },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  })
  try {
    const response = await get('/accounts/' + account + '/containers/me')
    const body = await response.json().catch(() => null)
    if (response.ok && body?.success === true && body.result) return null
    const code = body?.errors?.[0]?.code
    const suffix = Number.isInteger(code) && code > 0 && code < 10000000 ? ', code ' + code : ''
    const failure = 'Cloudflare Containers access failed (HTTP ' + response.status + suffix + ').'
    if (![401, 403].includes(response.status)) return failure

    // Account and user tokens have different verification endpoints.
    for (const path of ['/accounts/' + account + '/tokens/verify', '/user/tokens/verify']) {
      try {
        const verification = await get(path)
        if (!verification.ok) continue
        const result = await verification.json()
        if (result?.success !== true) continue
        if (result.result?.status === 'active') {
          return failure + (path.startsWith('/user/')
            ? ' User token active. Check account selection and Containers access.'
            : ' Account token active. Check Containers access on this account.')
        }
        if (['disabled', 'expired'].includes(result.result?.status)) {
          return failure + ' Token disabled or expired.'
        }
      } catch {
        // Preserve the original error without printing exception data.
      }
    }
    return failure + ' Token verification inconclusive. Check the token and account ID.'
  } catch {
    return 'Cloudflare Containers access check could not reach the API.'
  }
}

if (import.meta.main) {
  const failure = await checkAccess(process.env)
  if (failure) {
    console.error(failure)
    process.exitCode = 1
  } else {
    console.log('Cloudflare Containers account check passed.')
  }
}
