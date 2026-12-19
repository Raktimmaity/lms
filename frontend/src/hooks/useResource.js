import { useEffect, useRef, useState } from 'react'
import { clearCachedRequest, readCachedRequest, request } from '../services/api.js'

function catalogPage(path, page) {
  return `${path}${path.includes('?') ? '&' : '?'}limit=100&page=${page}`
}

function readCachedCatalog(path) {
  if (!path) return
  const items = []
  for (let page = 1; ; page++) {
    const data = readCachedRequest(catalogPage(path, page))?.data
    if (!data) return
    items.push(...data.items)
    if (page * data.limit >= data.total) return items
  }
}

export function useResource(path, { revalidate = false } = {}) {
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)
  const reload = useRef(null)

  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    const refresh = reload.current === path
    reload.current = null
    request(path, { signal: controller.signal, refresh, revalidate }).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ path, revision, data })
      },
      (error) => {
        if (!controller.signal.aborted) setResult({ path, revision, error })
      },
    )
    return () => controller.abort()
  }, [path, revision, revalidate])

  const current = result && result.path === path && result.revision === revision ? result : readCachedRequest(path)
  return {
    data: current?.data, previousData: result?.data, error: current?.error, loading: Boolean(path && !current),
    updateData(update) {
      if (current?.data === undefined) return
      setResult({ path, revision, data: update(current.data) })
    },
    retry() {
      clearCachedRequest(path)
      reload.current = path
      setRevision((value) => value + 1)
    },
  }
}

export function useCatalog(path, { revalidate = false } = {}) {
  const [result, setResult] = useState(null)
  const [revision, setRevision] = useState(0)
  const reload = useRef(null)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    const refresh = reload.current === path
    reload.current = null
    async function load() {
      const items = []
      for (let page = 1; !controller.signal.aborted; page++) {
        const response = await request(catalogPage(path, page), { signal: controller.signal, refresh, revalidate })
        items.push(...response.items)
        if (page * response.limit >= response.total) break
      }
      if (!controller.signal.aborted) setResult({ path, revision, items })
    }
    load().catch((error) => {
      if (!controller.signal.aborted) setResult({ path, revision, error })
    })
    return () => controller.abort()
  }, [path, revision, revalidate])
  const current = result && result.path === path && result.revision === revision ? result : null
  const cached = current ? undefined : readCachedCatalog(path)
  return {
    data: current?.items ?? cached, error: current?.error, loading: Boolean(path && !current && !cached),
    retry() {
      if (path) clearCachedRequest(catalogPage(path, 1))
      reload.current = path
      setRevision((value) => value + 1)
    },
  }
}

export function useList(path, initial = {}, options) {
  const [filters, setFilters] = useState(initial)
  const [page, setPage] = useState(1)
  const query = new URLSearchParams({ page })
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value)
  }
  const resource = useResource(path ? `${path}?${query}` : null, options)
  return {
    ...resource, page, setPage, filters,
    setFilter(key, value) {
      setFilters((current) => ({ ...current, [key]: value }))
      setPage(1)
    },
  }
}
