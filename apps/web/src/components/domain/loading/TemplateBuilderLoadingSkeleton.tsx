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
    templateEditorState.setDocumentOpen(document)
    return () => {
      templateEditorState.setOpen(false)
      templateEditorState.setDocumentOpen(false)
    }
  }, [document])

  if (document) {
    return (
      <div data-skeleton="template-builder-document" aria-busy="true">
        <LoadingSkeleton variant="template" />
      </div>
    )
  }

  return (
    <div data-skeleton="template-builder" aria-busy="true" className="flex min-w-0 flex-col gap-4">
      <div data-skeleton="template-builder-topbar" className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-3 pb-3">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-5 w-16" />
          <Skeleton className="h-7 w-48" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {["w-44", "w-44", "w-28"].map((width, index) => (
            <Skeleton key={index} className={`h-(--control-height) ${width}`} />
          ))}
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-3">
        {range(SECTIONS).map((section) => (
          <SectionSkeleton key={section} open={section === 1} />
        ))}
      </div>
    </div>
  )
}
