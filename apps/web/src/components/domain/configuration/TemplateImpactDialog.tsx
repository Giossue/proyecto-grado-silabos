"use client"

import { Save } from "lucide-react"
import type { TemplateDraftImpact } from "@/api/template"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useShownWhileClosing } from "@/lib/dialogExit"
import { impactLines } from "@/lib/processImpact"

type TemplateImpactDialogProps = { impact: TemplateDraftImpact | null; onConfirm: () => void; onCancel: () => void }

const syllabi = (count: number): string => (count === 1 ? "1 sílabo" : `${count} sílabos`)

export function TemplateImpactDialog({ impact, onConfirm, onCancel }: TemplateImpactDialogProps) {
  const shown = useShownWhileClosing(impact)
  const counted = shown?.counted !== false
  const lines = !shown || !counted ? [] : impactLines(shown)
  const careers = (shown?.careers.length ?? 0) > 1 ? shown!.careers : []

  return (
    <Dialog open={impact !== null} onOpenChange={(value) => { if (!value) onCancel() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sílabos afectados</DialogTitle>
          {counted ? (
            <DialogDescription>Al reanudar el proceso de sílabos en pausa:</DialogDescription>
          ) : (
            <DialogDescription data-impact-unknown>No se pudieron contar los sílabos afectados. Al reanudar el proceso de sílabos en pausa solo cambian los sílabos con respuestas afectadas: pierden lo que el formulario nuevo ya no acepta y los enviados o aprobados vuelven a borrador con su historial</DialogDescription>
          )}
        </DialogHeader>
        {lines.length ? (
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm" data-impact-lines>
            {lines.map((line) => <li key={line}>{line}</li>)}
          </ul>
        ) : null}
        {careers.length ? (
          <ul className="flex flex-col gap-1 text-sm text-muted-foreground" data-impact-careers>
            {careers.map((career) => <li key={career.name}>{career.name}: {syllabi(career.in_progress)}</li>)}
          </ul>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
          <Button type="button" onClick={onConfirm}>
            <Save data-icon="inline-start" aria-hidden="true" />
            {counted ? "Guardar" : "Guardar de todos modos"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
