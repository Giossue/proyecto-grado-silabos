"use client"

import type { LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useShownWhileClosing } from "@/lib/dialogExit"
import type { ImpactLine } from "@/lib/processImpact"

export type ProcessChanges = { message: string; lines: ImpactLine[] }

type ProcessChangesDialogProps = {
  changes: ProcessChanges | null
  confirmLabel: string
  icon: LucideIcon
  processing?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ProcessChangesDialog({ changes, confirmLabel, icon: Icon, processing = false, onConfirm, onCancel }: ProcessChangesDialogProps) {
  const shown = useShownWhileClosing(changes)

  return (
    <Dialog open={changes !== null} onOpenChange={(open) => { if (!open) onCancel() }}>
      <DialogContent data-process-changes>
        <DialogHeader>
          <DialogTitle>Sílabos afectados</DialogTitle>
          <DialogDescription>{shown?.message}</DialogDescription>
        </DialogHeader>
        {shown?.lines.length ? (
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm" data-impact-lines>
            {shown.lines.map(({ text, items }) => (
              <li key={text}>
                {text}
                {items ? (
                  <ul className="flex list-[circle] flex-col gap-1 pt-1 pl-5" data-impact-questions>
                    {items.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
          <Button type="button" disabled={processing} onClick={onConfirm}>
            <Icon data-icon="inline-start" aria-hidden="true" />
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
