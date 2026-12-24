import type { SupportDocumentEntry } from "@/api/support-documents"
import { entryStatus } from "@/components/domain/academic/supportDocumentStage"
import { StatusBadge } from "@/components/domain/StatusBadge"
import { FieldLabel } from "@/components/ui/field"
import { withoutEndPeriod } from "@/lib/text"

type SupportDocumentTitleProps = { entry: SupportDocumentEntry; editable: boolean; inputId?: string }

export function SupportDocumentTitle({ entry, editable, inputId }: SupportDocumentTitleProps) {
  const status = entryStatus(entry, editable)

  return (
    <div className="flex min-w-0 flex-col items-start gap-2">
      <FieldLabel htmlFor={inputId} required={entry.required}>
        {entry.name}
      </FieldLabel>
      {entry.hint ? <p className="text-sm text-muted-foreground">{withoutEndPeriod(entry.hint)}</p> : null}
      {status || entry.institutional ? (
        <div data-document-status="" className="flex flex-wrap gap-2">
          {status ? <StatusBadge {...status} /> : null}
          {entry.institutional ? <StatusBadge label="Institucional" tone="neutral" hint="Lo sube Administración, uno solo para todas las carreras." /> : null}
        </div>
      ) : null}
    </div>
  )
}
