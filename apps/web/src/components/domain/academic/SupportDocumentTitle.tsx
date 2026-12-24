import type { SupportDocumentEntry } from "@/api/support-documents"
import { stageDisplay } from "@/components/domain/academic/supportDocumentStage"
import { StatusBadge } from "@/components/domain/StatusBadge"
import { FieldLabel } from "@/components/ui/field"
import { withoutEndPeriod } from "@/lib/text"
import { cn } from "@/lib/utils"

type SupportDocumentTitleProps = { entry: SupportDocumentEntry; editable: boolean; inputId?: string; className?: string }

export function SupportDocumentTitle({ entry, editable, inputId, className }: SupportDocumentTitleProps) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <FieldLabel htmlFor={inputId} required={entry.required}>
          {entry.name}
        </FieldLabel>
        {entry.required && editable && entry.document === null ? <StatusBadge label="Requerido" tone="warning" /> : null}
        {entry.document ? <StatusBadge {...stageDisplay(entry.document, editable)} /> : null}
        {entry.institutional ? <StatusBadge label="Institucional" tone="neutral" hint="Documento único para todas las carreras, a cargo de Administración." /> : null}
      </div>
      {entry.hint ? <p className="text-sm text-muted-foreground">{withoutEndPeriod(entry.hint)}</p> : null}
    </div>
  )
}
