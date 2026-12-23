import { useSearchParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useState } from "react"
import { mergeUrlParams } from "@/lib/urlFilters"

export type SearchableFields<T> = (item: T) => (string | null | undefined)[]

export type ClientFilterDefinition<T> = {
  initial?: string
  matches: (item: T, value: string) => boolean
}

export type UseClientFilterReturn<T> = {
  search: string
  setSearch: (value: string) => void
  values: Record<string, string>
  setValue: (key: string, value: string) => void
  items: T[]
  active: boolean
  criteria: string
  clear: () => void
}

export const normalizeSearch = (value: string): string =>
  value
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")

const NO_FILTERS: Record<string, never> = {}

export function useClientFilter<T>(
  source: T[],
  searchable: SearchableFields<T>,
  filters: Record<string, ClientFilterDefinition<T>> = NO_FILTERS,
  syncUrl = false,
): UseClientFilterReturn<T> {
  const params = useSearchParams()
  const [search, setSearch] = useState(() => (syncUrl ? (params?.get("q") ?? "") : ""))
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(filters).map(([key, definition]) => [key, (syncUrl ? params?.get(key) : null) || (definition.initial ?? "all")])),
  )

  useEffect(() => {
    if (!syncUrl) return
    mergeUrlParams({ q: search.trim(), ...Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value === (filters[key]?.initial ?? "all") ? "" : value])) })
  }, [syncUrl, search, values, filters])

  const items = useMemo(() => {
    const term = normalizeSearch(search.trim())

    return source.filter((item) => {
      if (term !== "") {
        const haystack = searchable(item)
          .filter((value): value is string => Boolean(value))
          .map(normalizeSearch)
          .join(" ")
        if (!haystack.includes(term)) return false
      }

      for (const [key, definition] of Object.entries(filters)) {
        const value = values[key] ?? "all"
        if (value !== "all" && !definition.matches(item, value)) return false
      }

      return true
    })
  }, [source, search, values, searchable, filters])

  const setValue = useCallback((key: string, value: string): void => {
    setValues((current) => ({ ...current, [key]: value }))
  }, [])

  const clear = useCallback((): void => {
    setSearch("")
    setValues((current) => Object.fromEntries(Object.keys(current).map((key) => [key, "all"])))
  }, [])

  const active = search.trim() !== "" || Object.values(values).some((value) => value !== "all")
  const criteria = JSON.stringify([search, Object.values(values)])

  return { search, setSearch, values, setValue, items, active, criteria, clear }
}
