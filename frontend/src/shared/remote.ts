import { useEffect, useState } from 'react'
import { ApiError, api, errorText } from './api'

export function useRemote<T>(path: string | null, revision = 0) {
  const [cache, setCache] = useState(() => new Map<string, {
    revision: number; data?: T; error?: string; unauthorized?: boolean
  }>())
  const current = path ? cache.get(path) : undefined
  const fresh = current?.revision === revision
  useEffect(() => {
    if (!path || fresh) return
    const controller = new AbortController()
    function store(entry: { data?: T; error?: string; unauthorized?: boolean }) {
      if (!path || controller.signal.aborted) return
      setCache(previous => {
        const next = new Map(previous)
        next.delete(path)
        next.set(path, { revision, ...entry })
        if (next.size > 12) next.delete(next.keys().next().value!)
        return next
      })
    }
    api<T>(path, 'GET', undefined, controller.signal).then(
      data => store({ data }),
      error => {
        store({ error: errorText(error),
          unauthorized: error instanceof ApiError && error.status === 401 })
      },
    )
    return () => controller.abort()
  }, [path, revision, fresh])
  return { data: current?.data, error: current?.error ?? '', unauthorized: current?.unauthorized,
    loading: !!path && !fresh }
}
