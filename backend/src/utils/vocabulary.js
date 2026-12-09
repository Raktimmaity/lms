export async function fetchData(url, format = 'json') {
  const response = await fetch(url, { signal: AbortSignal.timeout(2500), redirect: 'error' })
  if (!response.ok) throw new Error('Vocabulary source unavailable.')
  return response[format]()
}

export function xmlText(value = '') {
  const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' }
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]*>/g, '')
    .replace(/&(amp|quot|apos|lt|gt|nbsp|#\d+|#x[\da-f]+);/gi, (entity, code) => {
      if (!code.startsWith('#')) return entities[code.toLowerCase()]
      const point = code[1].toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1))
      return point <= 0x10ffff ? String.fromCodePoint(point) : entity
    }).trim()
}

export async function translate(definition, language, script) {
  const query = new URLSearchParams({ q: definition, langpair: `en|${language}` })
  const response = await fetchData(`https://api.mymemory.translated.net/get?${query}`)
  const translation = xmlText(response.responseData?.translatedText)
  if (Number(response.responseStatus) !== 200 || !script.test(translation)) throw new Error('Translation unavailable.')
  return translation
}

export async function related(word, relation) {
  const query = new URLSearchParams({ [relation]: word, max: '4' })
  const entries = await fetchData(`https://api.datamuse.com/words?${query}`).catch(() => [])
  return Array.isArray(entries) ? entries.map((entry) => entry.word) : []
}

export function wordList(values, limit = 4) {
  return [...new Set(values.filter((value) => typeof value === 'string' && value.trim()))].slice(0, limit)
}
