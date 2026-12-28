import { createHash } from 'node:crypto'

const featured = [
  'http',
  'redis',
  'ui',
  'csv',
  'grpc',
  'image',
  'pg',
  'regex',
  'git',
  'svg',
  'tui',
  'bsqlite',
]
const sorts = ['featured', 'az', 'za', 'deps']
const limits = { default: 12, maximum: 25 }
const endpoints = {
  search: {
    path: '/api/v1/search',
    description: 'Find packages by keyword or browse a page of summaries.',
    parameters: {
      q: 'Up to 160 characters',
      page: 'Positive integer starting at 1',
      per_page: limits,
      category: 'Exact category',
      sort: sorts,
    },
    returns: ['items', 'total', 'page', 'per_page', 'total_pages', 'categories'],
  },
  package: {
    path: '/api/v1/packages/{id}.json',
    description: 'Package metadata and revisions, newest first.',
    returns: ['package', 'relations'],
  },
  versions: {
    path: '/api/v1/versions/{id}.json',
    description: 'Tagged revisions with commit SHA, dependencies and capabilities.',
    returns: ['id', 'versions'],
  },
}

export function metadata(catalog) {
  return {
    schema_version: 1,
    snapshot_id: createHash('sha256').update(JSON.stringify(catalog)).digest('hex'),
    generated_at: catalog.generated_at,
  }
}

function search(packages, params) {
  const {
    q = '',
    category = '',
    sort = 'featured',
    page = '1',
    per_page = '12',
  } = Object.fromEntries(params)
  const valid = (n) => /^[1-9]\d*$/.test(n) && Number.isSafeInteger(Number(n) * limits.maximum)
  if (
    !valid(page) ||
    !valid(per_page) ||
    Number(per_page) > limits.maximum ||
    q.length > 160 ||
    !sorts.includes(sort) ||
    [...params.keys()].some((key) => !Object.hasOwn(endpoints.search.parameters, key))
  )
    return null
  const term = q.trim().toLowerCase()
  const words = term.split(/\s+/)
  const matches = packages.filter((p) => {
    if (category && p.category !== category) return false
    const haystack = [p.name, p.description, p.category, p.repo].join(' ').toLowerCase()
    return words.every((w) => haystack.includes(w))
  })
  const score = (p) => {
    if (term && p.name.toLowerCase() === term) return -2
    if (term && p.name.toLowerCase().startsWith(words[0])) return -1
    const i = featured.indexOf(p.name)
    return i < 0 ? featured.length : i
  }
  matches.sort(
    (a, b) =>
      (sort === 'featured'
        ? score(a) - score(b)
        : sort === 'deps'
          ? b.versions[0].dependencies.length - a.versions[0].dependencies.length
          : 0) || (sort === 'za' ? -1 : 1) * a.name.localeCompare(b.name),
  )
  const start = (Number(page) - 1) * Number(per_page)
  const items = matches
    .slice(start, start + Number(per_page))
    .map(({ id, name, repo, path, description, category, official, versions }) => ({
      id,
      name,
      repo,
      path,
      description,
      category,
      official,
      latest: versions[0].tag,
    }))
  return {
    items,
    total: matches.length,
    page: Number(page),
    per_page: Number(per_page),
    total_pages: Math.ceil(matches.length / Number(per_page)),
  }
}

export function createApi(catalog) {
  const { packages } = catalog
  const meta = metadata(catalog)
  const categories = [...new Set(packages.map((p) => p.category).filter(Boolean))].sort()
  const byId = new Map(packages.map((p) => [p.id, p]))
  // Link only packages observed together at the same repository tag.
  const related = new Map()
  const key = (repo, tag, name) => JSON.stringify([repo, tag, name])
  for (const p of packages) {
    for (const { tag } of p.versions) {
      related.set(key(p.repo, tag, p.name), { id: p.id, tag, direct: [], usedBy: [] })
    }
  }
  for (const p of packages) {
    for (const { tag, dependencies } of p.versions) {
      const entry = related.get(key(p.repo, tag, p.name))
      for (const name of dependencies) {
        const target = related.get(key(p.repo, tag, name))
        if (!target) continue
        entry.direct.push({ id: target.id, name })
        target.usedBy.push({ id: p.id, name: p.name })
      }
    }
  }
  return function api(url, method = 'GET') {
    const reply = (body, status = 200) =>
      Response.json(
        { ...meta, ...body },
        {
          status,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'no-cache',
            ...(status === 405 ? { Allow: 'GET, HEAD' } : {}),
          },
        },
      )
    if (!['GET', 'HEAD'].includes(method)) return reply({ error: 'Read-only API' }, 405)
    if (url.pathname === '/api/discovery')
      return reply({
        api_version: 'v1',
        method: 'GET',
        endpoints,
        categories,
        package_count: packages.length,
      })
    if (url.pathname === endpoints.search.path) {
      const result = search(packages, url.searchParams)
      return result
        ? reply({ ...result, categories })
        : reply(
            {
              error: 'Invalid search parameters. See /api/discovery for supported keys and limits.',
            },
            400,
          )
    }
    const match = url.pathname.match(/^\/api\/v1\/(packages|versions)\/([A-Za-z0-9._-]+)\.json$/)
    const p = match && byId.get(match[2])
    if (!p) return reply({ error: 'Unknown endpoint or package' }, 404)
    if (match[1] === 'versions') return reply({ id: p.id, versions: p.versions })
    return reply({
      package: p,
      relations: p.versions.map((v) => related.get(key(p.repo, v.tag, p.name))),
    })
  }
}
