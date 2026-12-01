"use client"

import dynamic from "next/dynamic"
import { useMemo, useState } from "react"
import { TableForm } from "@/components/domain/syllabus/TableForm"
import { Skeleton } from "@/components/ui/skeleton"
import { emptyText, fieldSegments, joinSegments, type FieldSegment } from "@/lib/fieldSegments"
import type { TeacherOptions } from "@silabos/shared/lib/responseKinds"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

const FreeTextEditor = dynamic(() => import("@/components/domain/syllabus/FreeTextEditor").then((module) => module.FreeTextEditor), {
  loading: () => <Skeleton className="h-24 w-full" />,
})

type SegmentedFieldEditorProps = {
  id: string
  label: string
  value: DocumentNode
  disabled?: boolean
  options?: TeacherOptions | null
  fieldKey?: string | null
  rowTemplates?: Array<DocumentNode | null>
  onValueChange?: (value: DocumentNode) => void
}

export function SegmentedFieldEditor({ id, label, value, disabled = false, options = null, fieldKey = null, rowTemplates = [], onValueChange }: SegmentedFieldEditorProps) {
  const segments = useMemo(() => fieldSegments(value), [value])
  const texts = useMemo(() => segments.map((segment): DocumentNode | null => (segment.kind === "text" ? { type: "doc", content: segment.nodes } : null)), [segments])
  const [written, setWritten] = useState<ReadonlySet<number>>(() => new Set())
  const shown = (segment: FieldSegment, index: number): boolean => segment.kind === "table" || !emptyText(segment.nodes) || written.has(index)
  const firstText = segments.findIndex((segment, index) => segment.kind === "text" && shown(segment, index))

  const change = (index: number, next: FieldSegment): void => {
    if (!disabled) onValueChange?.(joinSegments(value, segments.map((segment, at) => (at === index ? next : segment))))
  }

  return (
    <div id={firstText < 0 ? id : undefined} className="flex min-w-0 flex-col gap-3" role="group" aria-label={label}>
      {segments.map((segment, index) =>
        !shown(segment, index) ? null : segment.kind === "table" ? (
          <TableForm
            key={index}
            id={`${id}-tabla-${segment.order}`}
            label={label}
            table={segment.node}
            newRow={rowTemplates[segment.order] ?? null}
            fieldKey={fieldKey}
            disabled={disabled}
            onChange={(node) => change(index, { ...segment, node })}
          />
        ) : (
          <FreeTextEditor
            key={index}
            id={index === firstText ? id : `${id}-texto-${index}`}
            label={index === firstText ? label : `${label} (continuación)`}
            value={texts[index]}
            disabled={disabled}
            plainPaste
            allowTables={false}
            lockTables
            options={index === firstText ? options : null}
            onValueChange={(next) => {
              if (!written.has(index)) setWritten((current) => new Set(current).add(index))
              change(index, { ...segment, nodes: next.content ?? [] })
            }}
          />
        ),
      )}
    </div>
  )
}
