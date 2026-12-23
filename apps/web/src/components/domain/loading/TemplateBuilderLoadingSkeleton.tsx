"use client"

import { useEffect } from "react"
import { TEMPLATE_COLUMN } from "@/components/domain/configuration/templateColumn"
import { EditorOpening } from "@/components/domain/loading/EditorOpening"
import { range } from "@/components/domain/loading/range"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { templateEditorState } from "@/state/templateEditor"

const SECTIONS = 6

function SectionSkeleton() {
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
    </div>
  )
}

/** Loading state of the template card builder: the sheet fills the screen, so its skeleton does too. */
export function TemplateBuilderLoadingSkeleton({ document = false }: { document?: boolean }) {
  useEffect(() => {
    templateEditorState.setDocumentOpen(document)
    return () => templateEditorState.setDocumentOpen(false)
  }, [document])

  if (document) {
    return (
      <div data-skeleton="template-builder-document" aria-busy="true">
        <EditorOpening />
      </div>
    )
  }

  return (
    <div data-skeleton="template-builder" aria-busy="true" className="flex min-w-0 flex-col gap-4">
      <div data-skeleton="template-builder-topbar" className={cn(TEMPLATE_COLUMN, "flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pb-3")}>
        <div className="flex flex-col gap-2">
          <Skeleton className="h-5 w-16" />
          <Skeleton className="h-7 w-48" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {["w-44", "w-28"].map((width, index) => (
            <Skeleton key={index} className={`h-(--control-height) ${width}`} />
          ))}
        </div>
      </div>
      <div className={cn(TEMPLATE_COLUMN, "flex flex-col gap-3")}>
        {range(SECTIONS).map((section) => (
          <SectionSkeleton key={section} />
        ))}
      </div>
    </div>
  )
}
