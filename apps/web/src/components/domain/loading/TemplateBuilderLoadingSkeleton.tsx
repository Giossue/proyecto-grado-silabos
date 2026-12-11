"use client"

import { useEffect } from "react"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { range } from "@/components/domain/loading/range"
import { Skeleton } from "@/components/ui/skeleton"
import { templateEditorState } from "@/state/templateEditor"

const SECTIONS = 6
const OPEN_FIELDS = 2

function SectionSkeleton({ open }: { open: boolean }) {
  return (
    <div data-skeleton="template-builder-section" className="flex min-w-0 flex-col gap-3">
      <div>
        <Skeleton className="h-6 w-32 rounded-b-none" />
        <div className="flex items-center gap-2 rounded-lg border bg-card p-4 shadow-xs sm:p-6">
          <Skeleton className="h-9 flex-1" />
          <Skeleton className="h-8 w-24" />
          <Skeleton className="size-8" />
        </div>
      </div>
      {open
        ? range(OPEN_FIELDS).map((field) => (
            <div key={field} className="flex flex-col gap-4 rounded-lg border bg-card p-4 shadow-xs sm:p-6">
              <div className="flex items-center gap-2">
                <Skeleton className="size-8" />
                <Skeleton className="h-9 flex-1" />
                <Skeleton className="h-9 w-60" />
              </div>
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-4 w-3/4" />
              <div className="flex justify-end gap-2 border-t pt-3">
                <Skeleton className="h-8 w-24" />
                <Skeleton className="h-8 w-24" />
                <Skeleton className="h-8 w-16" />
              </div>
            </div>
          ))
        : null}
    </div>
  )
}

/** Loading state of the template card builder: the editor hides the app menu, so the skeleton does too. */
export function TemplateBuilderLoadingSkeleton({ document = false }: { document?: boolean }) {
  useEffect(() => {
    templateEditorState.setOpen(true)
    return () => templateEditorState.setOpen(false)
  }, [])

  if (document) {
    return (
      <div data-skeleton="template-builder-document" aria-busy="true">
        <LoadingSkeleton variant="template" />
      </div>
    )
  }

  return (
    <div data-skeleton="template-builder" aria-busy="true" className="flex min-w-0 flex-col gap-4">
      <div data-skeleton="template-builder-topbar" className="sticky top-0 z-30 -mx-4 -mt-4 flex flex-wrap items-center gap-2 border-b bg-card px-4 py-2 sm:-mx-6 sm:-mt-6 sm:px-6">
        <Skeleton className="h-8 w-20" />
        <div className="ml-auto flex flex-wrap items-center gap-1">
          {["w-38", "w-38", "w-24"].map((width, index) => (
            <Skeleton key={index} className={`h-8 ${width}`} />
          ))}
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-3">
        <div className="flex justify-center pb-1">
          <Skeleton className="h-10 w-full max-w-xl" />
        </div>
        {range(SECTIONS).map((section) => (
          <SectionSkeleton key={section} open={section === 1} />
        ))}
      </div>
    </div>
  )
}
