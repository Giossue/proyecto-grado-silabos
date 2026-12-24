"use client"

import type { useRouter } from "next/navigation"
import { useEffect } from "react"
import { syncFilters } from "@/lib/urlFilters"

export function useFiltersInAddress(ready: boolean, router: ReturnType<typeof useRouter>, filters: Record<string, string>, page = 1): void {
  const address = JSON.stringify(filters)
  useEffect(() => {
    if (ready) syncFilters(router, JSON.parse(address) as Record<string, string>, page)
  }, [ready, router, address, page])
}
