const feed = 'https://www.merriam-webster.com/wotd/feed/rss2'
const dayMs = 86_400_000
const indiaOffsetMs = 330 * 60_000
const fallbackWords = [
  { word: 'diligent', definition: 'Careful and steady in your work.', bengali: 'পরিশ্রমী ও যত্নশীল', hindi: 'मेहनती और लगनशील',
    synonyms: ['hardworking', 'careful'], antonyms: ['lazy', 'careless'] },
  { word: 'generous', definition: 'Willing to give or share freely.', bengali: 'উদার', hindi: 'उदार',
    synonyms: ['giving', 'charitable'], antonyms: ['stingy', 'selfish'] },
  { word: 'tranquil', definition: 'Calm, quiet, and peaceful.', bengali: 'শান্ত ও নিরিবিলি', hindi: 'शांत और सुकूनभरा',
    synonyms: ['calm', 'peaceful'], antonyms: ['restless', 'turbulent'] },
  { word: 'reluctant', definition: 'Unwilling or hesitant to do something.', bengali: 'অনিচ্ছুক', hindi: 'अनिच्छुक',
    synonyms: ['hesitant', 'unwilling'], antonyms: ['eager', 'willing'] },
  { word: 'sincere', definition: 'Honest about what you think or feel.', bengali: 'আন্তরিক', hindi: 'ईमानदार और सच्चा',
    synonyms: ['genuine', 'honest'], antonyms: ['insincere', 'dishonest'] },
]

let cached

async function fetchData(url, format = 'json') {
  const response = await fetch(url, { signal: AbortSignal.timeout(2500), redirect: 'error' })
  if (!response.ok) throw new Error('Vocabulary source unavailable.')
  return response[format]()
}

function xmlText(value = '') {
  const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' }
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]*>/g, '')
    .replace(/&(amp|quot|apos|lt|gt|nbsp|#\d+|#x[\da-f]+);/gi, (entity, code) => {
      if (!code.startsWith('#')) return entities[code.toLowerCase()]
      const point = code[1].toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1))
      return point <= 0x10ffff ? String.fromCodePoint(point) : entity
    }).trim()
}

async function translate(definition, language, script) {
  const query = new URLSearchParams({ q: definition, langpair: `en|${language}` })
  const response = await fetchData(`https://api.mymemory.translated.net/get?${query}`)
  const translation = xmlText(response.responseData?.translatedText)
  if (Number(response.responseStatus) !== 200 || !script.test(translation)) throw new Error('Translation unavailable.')
  return translation
}

async function related(word, relation) {
  const query = new URLSearchParams({ [relation]: word, max: '4' })
  const entries = await fetchData(`https://api.datamuse.com/words?${query}`).catch(() => [])
  return Array.isArray(entries) ? entries.map((entry) => entry.word) : []
}

function wordList(values) {
  return [...new Set(values.filter((value) => typeof value === 'string' && value.trim()))].slice(0, 4)
}

async function onlineWord() {
  const rss = await fetchData(feed, 'text')
  const item = rss.match(/<item>([\s\S]*?)<\/item>/i)?.[1] ?? ''
  const word = xmlText(item.match(/<title>([\s\S]*?)<\/title>/i)?.[1]).replace(/^Word of the Day:\s*/i, '')
  if (!/^[a-z]{2,40}$/i.test(word)) throw new Error('No single-word English entry in the daily feed.')
  const dictionary = await fetchData(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`).catch(() => [])
  const audio = Array.isArray(dictionary) && dictionary.flatMap((entry) => entry.phonetics ?? [])
    .map((phonetic) => phonetic.audio)
    .find((url) => typeof url === 'string' && /^https:\/\/(?:api\.dictionaryapi\.dev|upload\.wikimedia\.org)\//i.test(url))
  if (!audio) throw new Error('Pronunciation audio unavailable.')
  const meanings = Array.isArray(dictionary) ? dictionary.flatMap((entry) => entry.meanings ?? []) : []
  const definitions = meanings.flatMap((meaning) => meaning.definitions ?? [])
  const definition = xmlText(item.match(/<(?:\w+:)?shortdef>([\s\S]*?)<\/(?:\w+:)?shortdef>/i)?.[1])
    || definitions[0]?.definition
  if (!definition) throw new Error('Definition unavailable.')
  const synonyms = wordList([...meanings, ...definitions].flatMap((entry) => entry.synonyms ?? []))
  const antonyms = wordList([...meanings, ...definitions].flatMap((entry) => entry.antonyms ?? []))
  const translationText = Buffer.byteLength(definition) <= 500 ? definition : word
  const [bengali, hindi, similar, opposite] = await Promise.all([
    translate(translationText, 'bn', /\p{Script=Bengali}/u),
    translate(translationText, 'hi', /\p{Script=Devanagari}/u),
    synonyms.length ? synonyms : related(word, 'rel_syn'),
    antonyms.length ? antonyms : related(word, 'rel_ant'),
  ])
  return { word, definition, bengali, hindi, synonyms: wordList(similar), antonyms: wordList(opposite), audio, online: true }
}

export function wordOfDay(now = new Date()) {
  const day = Math.floor((now.getTime() + indiaOffsetMs) / dayMs)
  const midnight = (day + 1) * dayMs - indiaOffsetMs
  if (cached?.day === day && cached.expiresAt > now.getTime()) return cached.result

  const entry = { day, expiresAt: midnight }
  entry.result = onlineWord().catch(() => {
    entry.expiresAt = Math.min(midnight, Date.now() + 10 * 60_000)
    return fallbackWords[day % fallbackWords.length]
  }).then((word) => ({ word, expiresAt: entry.expiresAt }))
  cached = entry
  return entry.result
}
