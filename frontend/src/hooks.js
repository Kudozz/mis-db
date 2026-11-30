// frontend/src/hooks.js
import { useEffect, useRef, useState, useCallback } from 'react'

export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

/**
 * const { data, loading, error, reload } = useFetch(() => api.getX(params), [JSON.stringify(params)], { pollMs: 15000 })
 * - re-runs when deps change, keeps the previous data on screen while reloading
 * - optional polling (near real-time); ignores responses from outdated requests
 */
export function useFetch(fn, deps = [], { pollMs } = {}) {
  const [state, setState] = useState({ data: null, loading: true, error: null })
  const [tick, setTick] = useState(0)
  const fnRef = useRef(fn)
  fnRef.current = fn
  const reload = useCallback(() => setTick(t => t + 1), [])

  useEffect(() => {
    let cancelled = false
    const run = first => {
      if (first) setState(s => ({ ...s, loading: true, error: null }))
      fnRef.current()
        .then(data => { if (!cancelled) setState({ data, loading: false, error: null }) })
        .catch(e => { if (!cancelled) setState(s => ({ ...s, loading: false, error: e?.message ?? String(e) })) })
    }
    run(true)
    const timer = pollMs ? setInterval(() => run(false), pollMs) : null
    return () => { cancelled = true; if (timer) clearInterval(timer) }
  }, [...deps, tick, pollMs])

  return { ...state, reload }
}

/**
 * Filter + pagination state for a browse page.
 * const c = useCatalog(api.browseVehicles, { search: '', branchId: '' }, { limit: 12, pollMs: 20000 })
 * c.f = current filters, c.set({ key: value }) updates and returns to page 1, c.data = { rows, total }
 */
export function useCatalog(fetcher, initial, { limit = 12, pollMs } = {}) {
  const [f, setF] = useState(initial)
  const [page, setPage] = useState(1)
  const debounced = useDebounced(f, 350)
  const params = { ...debounced, page, limit }
  const res = useFetch(() => fetcher(params), [JSON.stringify(params)], { pollMs })
  const set = patch => { setF(s => ({ ...s, ...patch })); setPage(1) }
  const reset = () => { setF(initial); setPage(1) }
  return { f, set, reset, page, setPage, limit, ...res }
}