// Draw an absolute position before paging so short final pages have equal odds.
export async function page(includeThirdParty, number = 1) {
  const query = new URLSearchParams({ includeThirdParty, page: number, per_page: 8, sort: 'az' })
  const response = await fetch('/api/v1/search?' + query, {signal: AbortSignal.timeout(8000)})
  if (!response.ok) throw Error('Search unavailable')
  const data = await response.json()
  if (!data.items.length) throw Error('Empty pool')
  return data
}

export async function draw(includeThirdParty, first) {
  first ??= await page(includeThirdParty)
  const position = Math.floor(Math.random() * first.total)
  const number = 1 + Math.floor(position / 8)
  const group = number === 1 ? first : await page(includeThirdParty, number)
  const slot = position % 8
  if (!group.items[slot]) throw Error('Catalog changed')
  return { items: group.items.concat(first.items).slice(0,8), slot }
}
