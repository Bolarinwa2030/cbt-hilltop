import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useDebouncedValue } from './useDebouncedValue'

type Patch = Record<string, string | undefined>

/**
 * List screens keep their filters, search and page number in the address bar, so refreshing, going back
 * and sharing a link all show the same list. `update` changes some of them and leaves the rest alone.
 */
export function useListParams() {
  const [params, setParams] = useSearchParams()
  const update = useCallback(
    (patch: Patch) =>
      setParams((prev) => {
        const next = new URLSearchParams(prev)
        for (const [key, value] of Object.entries(patch)) {
          if (value) next.set(key, value)
          else next.delete(key)
        }
        return next
      }, { replace: true }),
    [setParams],
  )
  return { params, update, setParams }
}

/**
 * A search box that waits until the person stops typing before it changes the address, and that
 * follows the address when it changes some other way (the back button, "Clear filters").
 */
export function useSearchBox(search: string, update: (patch: Patch) => void) {
  const [input, setInput] = useState(search)
  const [seen, setSeen] = useState(search)
  if (search !== seen) {
    setSeen(search)
    setInput(search)
  }
  const debounced = useDebouncedValue(input, 300)
  useEffect(() => {
    // Only act once typing has settled, so an address change from elsewhere is never overwritten by stale text.
    if (debounced === input && debounced !== search) update({ search: debounced, page: undefined })
  }, [debounced, input, search, update])
  return [input, setInput] as const
}
