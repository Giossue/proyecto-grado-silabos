import { ListTree } from "lucide-react"
import type { KeyboardEvent } from "react"

type TemplateOfficeStructureProps = { open: boolean; onToggle: () => void }

export function TemplateOfficeStructure({ open, onToggle }: TemplateOfficeStructureProps) {
  const pressed = (event: KeyboardEvent): void => {
    if (event.key !== "Enter" && event.key !== " ") return
    event.preventDefault()
    onToggle()
  }
  return (
    <li role="presentation" className={open ? "active" : undefined}>
      <a role="button" tabIndex={0} aria-pressed={open} data-sheet-structure onClick={onToggle} onKeyDown={pressed}>
        <ListTree size={14} aria-hidden="true" />
        Estructura
      </a>
    </li>
  )
}
