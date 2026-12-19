"use client"

import { Copy, FolderOpen, MoreVertical } from "lucide-react"
import { useRef, useState } from "react"
import { SupportDocumentsDialog, useSupportDocuments } from "@/components/domain/academic/SupportDocumentsDialog"
import { MenuTooltip } from "@/components/domain/MenuTooltip"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { restoreFocus } from "@/lib/focusReturn"

type CopySource = { id: string; parallel: string }

type SyllabusToolsMenuProps = {
  copySources: CopySource[]
  copyDisabled: boolean
  onCopy: (source: CopySource) => void
  supportDocuments: boolean
}

/** Menú de tres puntos del sílabo del docente: copiar desde otro paralelo y documentos de apoyo. */
export function SyllabusToolsMenu({ copySources, copyDisabled, onCopy, supportDocuments }: SyllabusToolsMenuProps) {
  const { documents, refresh } = useSupportDocuments()
  const [documentsOpen, setDocumentsOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const showDocuments = supportDocuments && documents.length > 0

  const changeDocumentsOpen = (value: boolean): void => {
    setDocumentsOpen(value)
    if (value) refresh()
    else restoreFocus(trigger.current)
  }

  if (copySources.length === 0 && !showDocuments && !documentsOpen) return null

  return (
    <>
      <MenuTooltip label="Más acciones">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button ref={trigger} type="button" variant="subtle" size="icon" aria-label="Más acciones">
              <MoreVertical aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuGroup>
              {copySources.map((source) => (
                <DropdownMenuItem key={source.id} disabled={copyDisabled} onSelect={() => onCopy(source)}>
                  <Copy data-icon="inline-start" aria-hidden="true" />
                  Copiar desde paralelo {source.parallel}
                </DropdownMenuItem>
              ))}
              {showDocuments ? (
                <DropdownMenuItem onSelect={() => changeDocumentsOpen(true)}>
                  <FolderOpen data-icon="inline-start" aria-hidden="true" />
                  Documentos de apoyo
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </MenuTooltip>
      <SupportDocumentsDialog documents={documents} open={documentsOpen} onOpenChange={changeDocumentsOpen} />
    </>
  )
}
