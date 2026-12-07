import { useEffect, useState } from 'react'
import { request } from '../services/api.js'

export function useResource(path) {
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    request(path, { signal: controller.signal }).then(
      (data) => setResult({ path, revision, data }),
      (error) => {
        if (!controller.signal.aborted) setResult({ path, revision, error })
      },
    )
    return () => controller.abort()
  }, [path, revision])

  const current = result && result.path === path && result.revision === revision ? result : null
  return { data: current?.data, error: current?.error, loading: Boolean(path && !current), retry: () => setRevision((value) => value + 1) }
}

export function useCatalog(path) {
  const [result, setResult] = useState(null)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    async function load() {
      const items = []
      const separator = path.includes('?') ? '&' : '?'
      for (let page = 1; !controller.signal.aborted; page++) {
        const response = await request(`${path}${separator}limit=100&page=${page}`, { signal: controller.signal })
        items.push(...response.items)
        if (page * response.limit >= response.total) break
      }
      if (!controller.signal.aborted) setResult({ path, revision, items })
    }
    load().catch((error) => {
      if (!controller.signal.aborted) setResult({ path, revision, error })
    })
    return () => controller.abort()
  }, [path, revision])
  const current = result && result.path === path && result.revision === revision ? result : null
  return { data: current?.items, error: current?.error, loading: Boolean(path && !current), retry: () => setRevision((value) => value + 1) }
}

export function useList(path, initial = {}) {
  const [filters, setFilters] = useState(initial)
  const [page, setPage] = useState(1)
  const query = new URLSearchParams({ page })
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value)
  }
  const resource = useResource(`${path}?${query}`)
  return {
    ...resource, page, setPage, filters,
    setFilter(key, value) {
      setFilters((current) => ({ ...current, [key]: value }))
      setPage(1)
    },
  }
}
