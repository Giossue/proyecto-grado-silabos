"use client"

import { RotateCcw, Save } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

type ReloadDialogProps = { open: boolean; onCancel: () => void; onDiscard: () => void; onSave: () => void }

export function ReloadDialog({ open, onCancel, onDiscard, onSave }: ReloadDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onCancel())}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>¿Recargar la página?</DialogTitle>
          <DialogDescription>Tiene cambios sin guardar. Si recarga sin guardar, los perderá</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="button" variant="destructive" onClick={onDiscard}>
            <RotateCcw data-icon="inline-start" aria-hidden="true" />
            Recargar sin guardar
          </Button>
          <Button type="button" onClick={onSave}>
            <Save data-icon="inline-start" aria-hidden="true" />
            Guardar y recargar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
