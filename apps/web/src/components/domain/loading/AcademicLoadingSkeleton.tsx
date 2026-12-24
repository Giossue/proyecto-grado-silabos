"use client"

import { useRef, type CSSProperties } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { useFillHeight } from "@/composables/useFillHeight"
import { MallaSelectorSkeleton } from "./MallaSelectorSkeleton"
import { range } from "./range"
import { TableLoadingSkeleton } from "./TableLoadingSkeleton"

type AcademicLoadingSkeletonProps = {
  mode?: "curriculum" | "schedule" | "teachers"
  rows?: number
}

const SUBJECTS_PER_LEVEL = [5, 5, 6, 6, 5, 6, 5, 5]
const units = (count: number): string => `calc(${count} * var(--unit))`

const BOARD = { "--unit": "clamp(0.2px, 100cqw / 2253, 1px)", width: units(2253), padding: units(48), gap: units(16) } as CSSProperties
const LEVEL: CSSProperties = { height: units(258) }
const EDGE: CSSProperties = { width: units(92) }
const SUBJECTS: CSSProperties = { gap: units(34), paddingInline: units(17) }
const SUBJECT: CSSProperties = { width: units(274), height: units(191) }

function LevelEdge({ className }: { className: string }) {
  return (
    <div className={`flex shrink-0 items-center justify-center bg-(--curriculum-cycle-chrome) ${className}`} style={EDGE}>
      <Skeleton className="h-3 w-1/2" />
    </div>
  )
}

function CurriculumSkeleton() {
  const canvas = useRef<HTMLDivElement>(null)
  const height = useFillHeight(canvas)

  // Same proportions as the canvas fitted to its width: sizes follow curriculumCanvasLayout (not imported, so this does not load the canvas library).
  return (
    <>
      <div data-skeleton="curriculum-selector" className="mx-auto -mb-3 w-full max-w-276">
        <MallaSelectorSkeleton />
      </div>
      <div className="-mb-4 pb-4 sm:-mb-6 sm:pb-6">
        <div ref={canvas} data-skeleton="curriculum-canvas" className="curriculum-canvas relative h-(--curriculum-canvas-height) min-h-96 overflow-hidden bg-background" style={height === null ? undefined : { height }}>
          <div className="@container absolute inset-y-0 right-0 left-14 overflow-hidden">
            <div data-skeleton="curriculum-board" className="mx-auto flex flex-col" style={BOARD}>
              {SUBJECTS_PER_LEVEL.map((subjects, level) => (
                <div key={level} data-skeleton="curriculum-level" className="flex shrink-0 overflow-hidden rounded-md bg-(--curriculum-lane) ring-1 ring-surface-ring" style={LEVEL}>
                  <LevelEdge className="border-r" />
                  <div className="flex min-w-0 flex-1 items-center" style={SUBJECTS}>
                    {range(subjects).map((subject) => (
                      <Skeleton key={subject} data-skeleton="curriculum-subject" className="shrink-0" style={SUBJECT} />
                    ))}
                  </div>
                  <LevelEdge className="border-l" />
                  <LevelEdge className="border-l" />
                </div>
              ))}
            </div>
          </div>
          <div data-skeleton="curriculum-controls" className="absolute bottom-1 left-3 flex flex-col gap-1">
            {range(5).map((control) => (
              <Skeleton key={control} className="size-(--control-height-sm)" />
            ))}
          </div>
        </div>
      </div>
    </>
  )
}

export function AcademicLoadingSkeleton({ mode = "schedule", rows = 5 }: AcademicLoadingSkeletonProps) {
  if (mode === "schedule") return <TableLoadingSkeleton data-skeleton="scheduled-subjects" rows={rows} columns={5} malla filters selection centered={[2]} cardLines={0} cardFields={2} />
  if (mode === "teachers") return <TableLoadingSkeleton data-skeleton="teachers" rows={rows} columns={3} filters badges={[3]} />

  return <CurriculumSkeleton />
}
