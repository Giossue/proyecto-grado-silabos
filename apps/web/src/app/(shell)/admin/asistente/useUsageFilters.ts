"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState, type FormEvent } from "react"
import { NO_SORT, type ServerSortState } from "@/composables/useServerSort"
import { sameKey } from "@/lib/queryClient"
import { queryOf, queryPage, queryText, syncFilters } from "@/lib/urlFilters"

const ALL = "all"

export type UsageFilters = { q: string; period: string; faculty: string; career: string; teacher: string; state: string; sort: string; dir: string }
export type UsageFilterKey = "period" | "faculty" | "career" | "teacher" | "state"

type Applied<T> = { page: number; filters: T }

export function useUsageFilters<Extra extends Record<string, string>>(extra: (query: Record<string, string>) => Extra) {
  type Filters = UsageFilters & Extra
  const router = useRouter()
  const searchParams = useSearchParams()
  const [initial] = useState((): Applied<Filters> => {
    const given = queryOf(searchParams)
    const query = Object.fromEntries(Object.entries(given).map(([key, value]) => [key, queryText(value)]))
    return { page: queryPage(query.page), filters: { q: query.q ?? "", period: query.period || ALL, faculty: query.faculty || ALL, career: query.career || ALL, teacher: query.teacher || ALL, state: query.state || ALL, ...extra(query), ...NO_SORT } }
  })
  const [filters, setFilters] = useState<Filters>(initial.filters)
  const [applied, setApplied] = useState(initial)

  const load = (page = 1, next: Filters = filters): boolean => {
    if (sameKey({ page, filters: next }, applied)) return false
    setApplied({ page, filters: next })
    return true
  }
  const change = (next: Partial<Filters>): void => {
    const current = { ...filters, ...next }
    setFilters(current)
    load(1, current)
  }

  return {
    router,
    filters,
    applied,
    active: filters.q !== "" || [filters.period, filters.faculty, filters.career, filters.teacher, filters.state].some((value) => value !== ALL),
    load,
    change,
    write: (next: Partial<Filters>): void => setFilters((current) => ({ ...current, ...next })),
    clear: (): void => change({ q: "", period: ALL, faculty: ALL, career: ALL, teacher: ALL, state: ALL } as Partial<Filters>),
    remove: (key: UsageFilterKey): void => change({ [key]: ALL } as Partial<Filters>),
    sortBy: (next: ServerSortState): void => change(next as Partial<Filters>),
    submit: (event: FormEvent<HTMLFormElement>): void => {
      event.preventDefault()
      load()
    },
  }
}

export function useFiltersInAddress(ready: boolean, router: ReturnType<typeof useRouter>, filters: Record<string, string>, page: number): void {
  const address = JSON.stringify(filters)
  useEffect(() => {
    if (ready) syncFilters(router, JSON.parse(address) as Record<string, string>, page)
  }, [ready, router, address, page])
}
