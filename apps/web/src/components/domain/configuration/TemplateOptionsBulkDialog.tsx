"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import type { ResponseOption } from "@silabos/shared/lib/responseKinds"

type TemplateOptionsBulkDialogProps = {
  open: boolean
  options: ResponseOption[]
  blocked: (option: ResponseOption) => string[]
  onOpenChange: (open: boolean) => void
  onApply: (titles: string[]) => void
}

const tidy = (title: string): string => title.replace(/\s+/g, " ").trim()
const same = (left: string, right: string): boolean => tidy(left).toLowerCase() === tidy(right).toLowerCase()
export const bulkTitles = (text: string): string[] => text.split(/\r?\n/).map(tidy).filter((title, index, all) => title !== "" && all.findIndex((other) => same(other, title)) === index)

function BulkForm({ options, blocked, onCancel, onApply }: { options: ResponseOption[]; blocked: (option: ResponseOption) => string[]; onCancel: () => void; onApply: (titles: string[]) => void }) {
  const [text, setText] = useState(() => options.map((option) => option.title).join("\n"))
  const titles = bulkTitles(text)
  const kept = options.filter((option) => !titles.some((title) => same(title, option.title)))
  const stuck = kept.filter((option) => blocked(option).length > 0)

  return (
    <>
      <Textarea value={text} rows={10} aria-label="Opciones, una por línea" data-bulk-text onChange={(event) => setText(event.target.value)} />
      {stuck.length ? (
        <p className="text-sm text-destructive-text" role="status" data-bulk-problem>
          {`No se puede quitar ${stuck.map((option) => `«${option.title}»`).join(", ")}: con ${stuck.length > 1 ? "ellas" : "ella"} se muestran preguntas. Quite primero esas preguntas o la condición.`}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="button" disabled={titles.length === 0 || stuck.length > 0} data-bulk-apply onClick={() => onApply(titles)}>
          Guardar
        </Button>
      </DialogFooter>
    </>
  )
}

export function TemplateOptionsBulkDialog({ open, options, blocked, onOpenChange, onApply }: TemplateOptionsBulkDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-bulk-dialog>
        <DialogHeader>
          <DialogTitle>Edición masiva de opciones</DialogTitle>
          <DialogDescription>Escriba una opción por línea. Las que ya existen conservan lo que depende de ellas</DialogDescription>
        </DialogHeader>
        {open ? <BulkForm options={options} blocked={blocked} onCancel={() => onOpenChange(false)} onApply={(titles) => { onApply(titles); onOpenChange(false) }} /> : null}
      </DialogContent>
    </Dialog>
  )
}
