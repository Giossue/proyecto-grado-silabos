"use client"

import { ArrowDown, ArrowUp } from "lucide-react"
import { useState } from "react"
import type { TemplateSectionPayload } from "@/api/template"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

type TemplateSectionOrderDialogProps = {
  open: boolean
  sections: TemplateSectionPayload[]
  onOpenChange: (open: boolean) => void
  onSave: (ids: string[]) => void
}

const titleOf = (section: TemplateSectionPayload, index: number): string => section.title.trim() || `Sección ${index + 1}`

function OrderList({ sections, onCancel, onSave }: { sections: TemplateSectionPayload[]; onCancel: () => void; onSave: (ids: string[]) => void }) {
  const [order, setOrder] = useState(() => sections.map((section) => section.id))
  const byId = new Map(sections.map((section) => [section.id, section]))
  const move = (index: number, direction: -1 | 1): void =>
    setOrder((current) => {
      const next = [...current]
      const [item] = next.splice(index, 1)
      next.splice(index + direction, 0, item!)
      return next
    })
  const changed = order.some((id, index) => id !== sections[index]?.id)

  return (
    <>
      <ol className="flex max-h-[60vh] flex-col divide-y overflow-y-auto rounded-md border" data-order-list>
        {order.map((id, index) => {
          const name = titleOf(byId.get(id)!, index)
          return (
            <li key={id} className="flex items-center gap-2 px-3 py-2" data-order-item={id}>
              <span className="w-6 shrink-0 text-sm text-muted-foreground">{index + 1}</span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
              <Button type="button" variant="outline" size="icon-sm" aria-label={`Subir «${name}»`} disabled={index === 0} data-order-up onClick={() => move(index, -1)}>
                <ArrowUp aria-hidden="true" />
              </Button>
              <Button type="button" variant="outline" size="icon-sm" aria-label={`Bajar «${name}»`} disabled={index === order.length - 1} data-order-down onClick={() => move(index, 1)}>
                <ArrowDown aria-hidden="true" />
              </Button>
            </li>
          )
        })}
      </ol>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="button" disabled={!changed} data-order-save onClick={() => onSave(order)}>
          Guardar
        </Button>
      </DialogFooter>
    </>
  )
}

export function TemplateSectionOrderDialog({ open, sections, onOpenChange, onSave }: TemplateSectionOrderDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-order-dialog>
        <DialogHeader>
          <DialogTitle>Reordenar las secciones</DialogTitle>
          <DialogDescription>Suba o baje cada sección hasta dejarlas en el orden que quiera</DialogDescription>
        </DialogHeader>
        {open ? <OrderList sections={sections} onCancel={() => onOpenChange(false)} onSave={(ids) => { onSave(ids); onOpenChange(false) }} /> : null}
      </DialogContent>
    </Dialog>
  )
}
