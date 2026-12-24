import ApiError from './ApiError.js'
import { fetchData, related, translate, wordList } from './vocabulary.js'

const entriesByWord = new Map()
const bengaliScript = /\p{Script=Bengali}/u
const wiktionary = 'https://en.wiktionary.org'
const partsOfSpeech = new Map([
  ['n', 'noun'], ['v', 'verb'], ['adj', 'adjective'], ['adv', 'adverb'], ['u', 'other'],
])

async function fallbackEntries(word) {
  const query = new URLSearchParams({ sp: word, md: 'd', max: '10' })
  const matches = await fetchData(`https://api.datamuse.com/words?${query}`)
  if (!Array.isArray(matches)) throw new Error('Unexpected Datamuse response')

  const meanings = new Map()
  const match = matches.find((item) => item?.word?.toLowerCase() === word)
  for (const sense of match?.defs ?? []) {
    const separator = sense.indexOf('\t')
    if (separator < 0) continue
    const definition = sense.slice(separator + 1).trim()
    if (!definition) continue
    const partOfSpeech = partsOfSpeech.get(sense.slice(0, separator)) ?? 'other'
    if (!meanings.has(partOfSpeech)) meanings.set(partOfSpeech, { partOfSpeech, definitions: [] })
    meanings.get(partOfSpeech).definitions.push({ definition })
  }

  return [{ meanings: [...meanings.values()] }]
}

async function fetchDefinitions(word) {
  let entries
  try {
    const response = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, {
      signal: AbortSignal.timeout(4500), redirect: 'error',
    })
    if (response.status !== 404) {
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      entries = await response.json()
      if (!Array.isArray(entries)) throw new Error('Unexpected dictionary response')
    }
  } catch (error) {
    console.warn('Free Dictionary API lookup failed:', error.cause?.code ?? error.message)
    try {
      entries = await fallbackEntries(word)
    } catch (fallbackError) {
      console.warn('Datamuse dictionary fallback failed:', fallbackError.cause?.code ?? fallbackError.message)
      throw new ApiError(503, 'Dictionary lookup is temporarily unavailable. Please try again.')
    }
  }

  const sourceMeanings = Array.isArray(entries) ? entries.flatMap((entry) => entry.meanings ?? []) : []
  const meanings = sourceMeanings.map(({ partOfSpeech, definitions }) => ({
    partOfSpeech,
    definitions: (definitions ?? []).slice(0, 5).map(({ definition, example }) => ({ definition, example })),
  })).filter(({ definitions }) => definitions.length).slice(0, 8)
  if (!meanings.length) throw new ApiError(404, `No dictionary entry found for “${word}”.`)

  const phonetic = entries.find((entry) => entry.phonetic)?.phonetic
    ?? entries.flatMap((entry) => entry.phonetics ?? []).find(({ text }) => text)?.text
  const sources = sourceMeanings.flatMap((meaning) => [meaning, ...meaning.definitions ?? []])
  const synonyms = wordList(sources.flatMap((item) => item.synonyms ?? []), 8)
  const antonyms = wordList(sources.flatMap((item) => item.antonyms ?? []), 8)
  return { word, phonetic, meanings, synonyms, antonyms }
}

async function wiktionaryBengali(word) {
  const params = new URLSearchParams({ action: 'parse', page: word, prop: 'wikitext', redirects: '1', format: 'json', formatversion: '2' })
  const response = await fetch(`${wiktionary}/w/api.php?${params}`, {
    signal: AbortSignal.timeout(2500), redirect: 'error',
    headers: { 'User-Agent': 'LexoraLMS/1.0 (student dictionary lookup)' },
  })
  if (!response.ok) return []
  const { parse } = await response.json()
  const sections = typeof parse?.wikitext === 'string' ? parse.wikitext.split(/^== *([^=\n]+?) *==[ \t]*\r?$/m) : []
  const englishIndex = sections.findIndex((heading, index) => index % 2 && heading.trim() === 'English')
  if (englishIndex < 0) return []
  const english = sections[englishIndex + 1]
  const terms = [...english.matchAll(/\{\{(?:t\+?|tt\+?)\|bn\|([^|{}]+)[|}]/g)]
    .map(([, term]) => term.trim())
    .filter((term) => bengaliScript.test(term) && /^[\p{Script=Bengali}\p{M}\u200c\u200d -]+$/u.test(term))
  return wordList(terms, 8)
}

async function enrichEntry({ word, phonetic, meanings, synonyms, antonyms }) {
  const definitions = meanings.flatMap((meaning) => meaning.definitions)
  // Translate common senses first. The translation service limits free usage and request size.
  const shortDefinitions = [...new Set([
    ...meanings.map(({ definitions: [first] }) => first.definition),
    ...definitions.map(({ definition }) => definition),
  ])].filter((definition) => Buffer.byteLength(definition) <= 500).slice(0, 6)
  const fallback = wiktionaryBengali(word).catch(() => [])
  const [similar, opposite, translations] = await Promise.all([
    synonyms.length ? synonyms : related(word, 'rel_syn'),
    antonyms.length ? antonyms : related(word, 'rel_ant'),
    Promise.all(shortDefinitions.map(async (definition) => [
      definition, await translate(definition, 'bn', bengaliScript).catch(() => undefined),
    ])),
  ])
  const bengaliByDefinition = new Map(translations)
  const bengaliWords = translations.some(([, translation]) => translation) ? [] : await fallback
  return {
    word, phonetic,
    meanings: meanings.map((meaning) => ({
      ...meaning,
      definitions: meaning.definitions.map((definition) => ({
        ...definition, bengali: bengaliByDefinition.get(definition.definition),
      })),
    })),
    synonyms: wordList(similar, 8), antonyms: wordList(opposite, 8),
    ...(bengaliWords.length && { bengaliWords, bengaliSource: `${wiktionary}/wiki/${encodeURIComponent(word)}#English` }),
  }
}

function cachedEntry(word) {
  const existing = entriesByWord.get(word)
  if (existing && existing.expiresAt > Date.now()) return existing
  entriesByWord.delete(word)
  if (entriesByWord.size >= 128) entriesByWord.delete(entriesByWord.keys().next().value)

  const pending = { expiresAt: Infinity }
  pending.definitions = fetchDefinitions(word).then((entry) => {
    pending.expiresAt = Date.now() + 3_600_000
    return entry
  }).catch((error) => {
    if (entriesByWord.get(word) === pending) entriesByWord.delete(word)
    throw error
  })
  entriesByWord.set(word, pending)
  return pending
}

function dictionaryEntry(word, retryMissing) {
  const entry = cachedEntry(word)
  if (!entry.full || entry.fullExpiresAt <= Date.now() || (retryMissing && entry.missingBengali)) {
    entry.missingBengali = false
    entry.fullExpiresAt = Infinity
    entry.full = entry.definitions.then(enrichEntry).then((result) => {
      const hasBengali = result.bengaliWords?.length || result.meanings.some(({ definitions }) => definitions.some(({ bengali }) => bengali))
      entry.missingBengali = !hasBengali
      entry.fullExpiresAt = Date.now() + (hasBengali ? 3_600_000 : 60_000)
      return result
    }).catch((error) => {
      entry.fullExpiresAt = 0
      throw error
    })
  }
  return entry.full
}

export async function dictionarySuggestions(word) {
  const query = new URLSearchParams({ s: word, max: '6' })
  const matches = await fetchData(`https://api.datamuse.com/sug?${query}`)
  return Array.isArray(matches)
    ? wordList(matches.map((item) => item.word).filter((item) => item !== word), 5)
    : []
}

export async function lookupDictionary(word, { retryMissing = false } = {}) {
  try {
    return await dictionaryEntry(word, retryMissing)
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error
  }

  if (/([a-z])\1$/.test(word)) {
    try {
      return await dictionaryEntry(word.slice(0, -1), retryMissing)
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 404) throw error
    }
  }

  const suggestions = await dictionarySuggestions(word).catch(() => [])
  throw new ApiError(404, `No dictionary entry found for “${word}”.`, { suggestions })
}
