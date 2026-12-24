import assert from 'node:assert/strict'
import test from 'node:test'
import { lookupDictionary } from '../src/utils/dictionary.js'

test('dictionary shows Bengali word meanings when definition translation fails', async (t) => {
  let translatorAvailable = false
  t.mock.method(globalThis, 'fetch', async (url) => {
    const { hostname } = new URL(url)
    if (hostname === 'api.dictionaryapi.dev') return Response.json([{
      meanings: [{ partOfSpeech: 'adjective', definitions: [{ definition: 'Showing care and steady effort.' }] }],
    }])
    if (hostname === 'api.mymemory.translated.net') {
      return Response.json(translatorAvailable
        ? { responseStatus: 200, responseData: { translatedText: 'যত্ন ও ধারাবাহিক চেষ্টা দেখায়।' } }
        : { responseStatus: 429, responseData: { translatedText: 'Quota exceeded.' } })
    }
    if (hostname === 'en.wiktionary.org') return Response.json({
      parse: { wikitext: '==English==\n====Translations====\n* Bengali: {{t+|bn|পরিশ্রমী}}, {{t|bn|অধ্যবসায়ী}}\n==French==\n* Bengali: {{t|bn|বাদ}}' },
    })
    return Response.json([])
  })

  const fallback = await lookupDictionary('diligent')
  assert.deepEqual(fallback.bengaliWords, ['পরিশ্রমী', 'অধ্যবসায়ী'])
  assert.equal(fallback.bengaliSource, 'https://en.wiktionary.org/wiki/diligent#English')
  assert.equal(fallback.meanings[0].definitions[0].bengali, undefined)

  translatorAvailable = true
  const translated = await lookupDictionary('industrious')
  assert.equal(translated.meanings[0].definitions[0].bengali, 'যত্ন ও ধারাবাহিক চেষ্টা দেখায়।')
  assert.equal(translated.bengaliWords, undefined)
})
