"use client"

import { FileSpreadsheet, MoreVertical } from "lucide-react"
import { useRef, useState, type ComponentProps } from "react"
import { ImportSpreadsheetDialog } from "@/components/domain/ImportSpreadsheetDialog"
import { MenuTooltip } from "@/components/domain/MenuTooltip"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { restoreFocus } from "@/lib/focusReturn"

type ImportSpreadsheetMenuProps = Omit<ComponentProps<typeof ImportSpreadsheetDialog>, "showTrigger" | "open" | "onOpenChange">

export function ImportSpreadsheetMenu(props: ImportSpreadsheetMenuProps) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)

  const changeOpen = (value: boolean): void => {
    setOpen(value)
    if (!value) restoreFocus(trigger.current)
  }

  return (
    <>
      <MenuTooltip label="Más acciones">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button ref={trigger} type="button" variant="ghost" size="icon" aria-label="Más acciones">
              <MoreVertical aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuGroup>
              <DropdownMenuItem onSelect={() => setOpen(true)}>
                <FileSpreadsheet data-icon="inline-start" aria-hidden="true" />
                Importar desde Excel
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </MenuTooltip>
      <ImportSpreadsheetDialog {...props} showTrigger={false} open={open} onOpenChange={changeOpen} />
    </>
  )
}
