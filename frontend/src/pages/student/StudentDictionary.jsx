import { BookA, History, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { Resource } from '../../components/admin/ui.jsx'
import { useResource } from '../../hooks/useResource.js'

function normalizeWord(value) {
  return value.trim().toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ')
}

const historyLimit = 10

function readHistory(key) {
  if (!key) return []
  try {
    const words = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(words) ? words.filter(word => typeof word === 'string' && word.length <= 64).slice(0, historyLimit) : []
  } catch {
    return []
  }
}

export default function StudentDictionary() {
  const userId = useSelector(state => state.auth.user?._id)
  return <DictionarySearch key={userId} historyKey={userId && `lms:dictionary:${userId}`} />
}

function DictionarySearch({ historyKey }) {
  const [recent, setRecent] = useState(() => readHistory(historyKey))
  const [query, setQuery] = useState('')
  const [word, setWord] = useState('')
  const [suggestionQuery, setSuggestionQuery] = useState('')
  const [showSuggestions, setShowSuggestions] = useState(false)
  const normalized = normalizeWord(query)
  const canSuggest = normalized.length >= 2 && /^[a-z]+(?:[' -][a-z]+)*$/.test(normalized)
  useEffect(() => {
    if (!canSuggest || !showSuggestions) return
    const timer = window.setTimeout(() => setSuggestionQuery(normalized), 160)
    return () => window.clearTimeout(timer)
  }, [canSuggest, normalized, showSuggestions])

  const suggestionResource = useResource(showSuggestions && canSuggest && normalized === suggestionQuery
    ? `/student/dictionary/suggestions/${encodeURIComponent(normalized)}` : null)
  const resource = useResource(word ? `/student/dictionary/${encodeURIComponent(word)}` : null)
  const entry = resource.data
  const missingBengali = entry && !entry.bengaliWords?.length
    && !entry.meanings.some(({ definitions }) => definitions.some(({ bengali }) => bengali))
  const lookupSuggestions = normalized === word ? resource.error?.errors?.suggestions ?? [] : []
  const suggestions = [...new Set([...lookupSuggestions, ...suggestionResource.data ?? []])].slice(0, 5)

  function updateHistory(words) {
    setRecent(words)
    if (!historyKey) return
    try {
      if (words.length) localStorage.setItem(historyKey, JSON.stringify(words))
      else localStorage.removeItem(historyKey)
    } catch {
      // WebViews without local storage can still keep history while this screen is open.
    }
  }

  function lookUp(value) {
    const next = normalizeWord(value)
    if (!next) return
    if (next.length <= 64 && /^[a-z]+(?:[' -][a-z]+)*$/.test(next)) {
      updateHistory([next, ...recent.filter(item => item !== next)].slice(0, historyLimit))
    }
    setShowSuggestions(false)
    setQuery(next)
    setSuggestionQuery(next)
    if (next === word && (missingBengali || (resource.error && resource.error.status !== 404))) resource.retry()
    else setWord(next)
  }

  return <section aria-labelledby="student-dictionary-title" className="space-y-3 pt-2">
    <div className="relative z-10" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setShowSuggestions(false)
    }} onKeyDown={(event) => {
      if (event.key === 'Escape') {
        if (event.currentTarget.querySelector('ul')?.contains(event.target)) {
          event.currentTarget.querySelector('input')?.focus()
        }
        setShowSuggestions(false)
      }
      if (event.key === 'ArrowDown' && event.target.tagName === 'INPUT' && showSuggestions && suggestions.length) {
        event.preventDefault()
        event.currentTarget.querySelector('ul button')?.focus()
      }
    }}>
      <div className="student-summary-hero student-tone-blue">
        <BookA className="student-summary-art" aria-hidden="true" strokeWidth={1.25} />
        <form onSubmit={(event) => {
          event.preventDefault()
          lookUp(normalized)
        }} className="relative w-full space-y-2">
          <label htmlFor="student-dictionary-word" className="block text-sm font-semibold">Look up an English word</label>
          <div className="relative">
            <input id="student-dictionary-word" type="search" autoComplete="off" required maxLength={64}
              value={query} onFocus={() => setShowSuggestions(true)} onChange={(event) => {
                setQuery(event.target.value)
                if (!event.target.value.trim()) setWord('')
                setShowSuggestions(true)
              }} placeholder="e.g. diligent"
              className="min-h-11 w-full appearance-none rounded-full border-0 bg-white pr-12 pl-4 text-sm text-slate-900 shadow-none outline-none focus:bg-indigo-50 focus:ring-0" />
            <button type="submit" aria-label="Search"
              className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-full text-indigo-800 hover:bg-indigo-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-700">
              <Search size={19} aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
      {showSuggestions && suggestions.length > 0 && <ul aria-label="Dictionary suggestions"
        className="absolute inset-x-4 top-[calc(100%-0.75rem)] divide-y divide-slate-100 overflow-hidden rounded-xl border border-indigo-100 bg-white shadow-lg">
        {suggestions.map((suggestion) => <li key={suggestion}>
          <button type="button" className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left text-sm font-semibold text-slate-900 hover:bg-indigo-50 focus-visible:bg-indigo-50"
            onPointerDown={(event) => event.preventDefault()} onClick={() => lookUp(suggestion)}>
            <Search size={15} className="shrink-0 text-indigo-500" aria-hidden="true" />
            <span className="min-w-0 wrap-anywhere">{suggestion}</span>
          </button>
        </li>)}
      </ul>}
    </div>
    {!normalized && recent.length > 0 && <section aria-labelledby="dictionary-history-title" className="student-panel">
      <div className="flex items-center justify-between gap-2">
        <h3 id="dictionary-history-title" className="flex items-center gap-2 text-sm font-bold">
          <History size={16} aria-hidden="true" /> Recent searches
        </h3>
        <button type="button" onClick={() => updateHistory([])} aria-label="Clear dictionary search history"
          className="min-h-10 text-xs font-semibold text-primary-dark hover:underline">Clear all</button>
      </div>
      <ul className="flex gap-2 overflow-x-auto overscroll-x-contain py-1">
        {recent.map(item => <li key={item} className="shrink-0">
          <button type="button" onClick={() => lookUp(item)}
            className="min-h-10 rounded-full bg-primary-light px-3 text-sm font-medium text-primary-dark hover:underline">
            {item}
          </button>
        </li>)}
      </ul>
    </section>}
    {resource.error?.status === 404 ? <p className="student-panel text-sm font-semibold" role="status">{resource.error.message}</p>
      : <Resource resource={resource}>
      {entry && <article className="student-panel space-y-4" aria-live="polite">
        <div>
          {word !== entry.word && <p className="mb-1 text-xs text-secondary">Showing results for <strong>{entry.word}</strong></p>}
          <h2 className="text-2xl font-bold wrap-anywhere">{entry.word}</h2>
          {entry.phonetic && <p className="text-sm text-secondary">{entry.phonetic}</p>}
        </div>
        {missingBengali && <div className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-950">
          <p role="status">Bengali meanings are currently unavailable.</p>
          <button type="button" onClick={resource.retry} className="min-h-11 font-semibold underline">Retry Bengali meanings</button>
        </div>}
        {entry.bengaliWords?.length > 0 && <section className="space-y-1 rounded-xl bg-blue-50 p-3 text-blue-950">
          <h3 className="text-sm font-semibold">Bengali word meanings</h3>
          <p lang="bn" className="text-base leading-relaxed wrap-anywhere">{entry.bengaliWords.join(' · ')}</p>
          <a href={entry.bengaliSource} target="_blank" rel="noreferrer" className="text-xs underline">Wiktionary</a>
        </section>}
        {entry.meanings.map(({ partOfSpeech, definitions }, index) => <section key={index} className="border-t border-indigo-100 pt-3">
          <h3 className="inline-block rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-bold text-indigo-900">{partOfSpeech}</h3>
          <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm marker:font-bold marker:text-indigo-700">
            {definitions.map(({ definition, example, bengali }, position) => <li key={position}>
              <p className="wrap-anywhere">{definition}</p>
              {bengali && <p className="mt-1 rounded-lg bg-blue-50 px-2 py-1.5 text-base leading-relaxed text-blue-950 wrap-anywhere" lang="bn">{bengali}</p>}
              {example && <p className="mt-0.5 text-xs text-secondary italic wrap-anywhere">{example}</p>}
            </li>)}
          </ol>
        </section>)}
        <dl className="grid grid-cols-2 gap-3 border-t border-indigo-100 pt-3">
          {[
            ['Synonyms', entry.synonyms, 'bg-emerald-800'],
            ['Antonyms', entry.antonyms, 'bg-violet-800'],
          ].map(([label, words, color]) => <div key={label} className="min-w-0">
            <dt className="text-xs font-bold text-secondary">{label}</dt>
            <dd className="mt-1.5">
              {words?.length ? <ul className="flex flex-wrap gap-1.5">
                {words.map((item) => <li key={item} className={`max-w-full rounded-full px-2.5 py-1 text-xs font-semibold text-white wrap-anywhere ${color}`}>{item}</li>)}
              </ul> : <span className="text-xs text-secondary">None listed</span>}
            </dd>
          </div>)}
        </dl>
      </article>}
    </Resource>}
  </section>
}
