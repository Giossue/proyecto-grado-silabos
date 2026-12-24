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
    <div data-skeleton="template-builder-section" className="flex min-w-0 flex-col">
      <div className="-mb-px flex h-7 w-39 items-center rounded-t-md bg-muted px-3">
        <Skeleton className="h-3 w-full" />
      </div>
      <div className="flex min-w-0 flex-col gap-1 rounded-lg rounded-tl-none border bg-card p-4 shadow-xs sm:p-6">
        <div className="flex h-5 items-center">
          <Skeleton className="h-3.5 w-40" />
        </div>
        <div className="flex min-w-0 items-center gap-1">
          <Skeleton className="h-(--control-height) flex-1" />
          {range(2).map((action) => (
            <div key={action} className="flex size-(--control-height-sm) items-center justify-center">
              <Skeleton className="size-4" />
            </div>
          ))}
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
      <div data-skeleton="template-builder-topbar" className={cn(TEMPLATE_COLUMN, "flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pb-3 max-sm:pt-2")}>
        <div className="flex flex-col gap-2">
          <div className="flex h-6.5 items-center">
            <Skeleton className="h-4 w-19" />
          </div>
          <Skeleton className="h-7 w-29" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {["w-46", "w-26"].map((width, index) => (
            <Skeleton key={index} className={`h-(--control-height) ${width}`} />
          ))}
        </div>
      </div>
      <div className={cn(TEMPLATE_COLUMN, "flex flex-col gap-6")}>
        {range(SECTIONS).map((section) => (
          <SectionSkeleton key={section} />
        ))}
      </div>
    </div>
  )
}
