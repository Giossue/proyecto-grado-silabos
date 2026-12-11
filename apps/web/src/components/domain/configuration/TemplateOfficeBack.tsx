import { ArrowLeft } from "lucide-react"
import type { KeyboardEvent } from "react"

export function TemplateOfficeBack({ onBack }: { onBack: () => void }) {
  const pressed = (event: KeyboardEvent): void => {
    if (event.key !== "Enter" && event.key !== " ") return
    event.preventDefault()
    onBack()
  }
  return (
    <li role="presentation">
      <a role="button" tabIndex={0} onClick={onBack} onKeyDown={pressed}>
        <ArrowLeft size={14} aria-hidden="true" />
        Volver
      </a>
    </li>
  )
}
