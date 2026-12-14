type Param = string | number | boolean | undefined | null

/** Builds "?a=1&b=2", skipping empty values. */
export function qs(params: object) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params) as [string, Param][]) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  }
  const out = search.toString()
  return out ? `?${out}` : ''
}

export interface ListParams {
  page?: number
  pageSize?: number
  search?: string
}
