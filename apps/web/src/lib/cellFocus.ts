const SELECTABLE = ["text", "search", "url", "tel", "password"]

const CELL_CONTROL = "textarea, input:not([type='checkbox']):not([type='radio']):not([type='hidden'])"

export function focusCellControl(event: MouseEvent): void {
  if (event.button !== 0 || !(event.target instanceof Element)) return
  const target = event.target
  if (target.closest(`${CELL_CONTROL}, button, a, select, label, [role='checkbox'], [role='radio'], [role='combobox'], .ProseMirror`)) return
  const cell = target.closest("td, th")
  if (!cell) return
  const controls = [...cell.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(CELL_CONTROL)]
  const control = controls.length === 1 ? controls[0]! : null
  if (!control || control.disabled || control.readOnly) return
  event.preventDefault()
  control.focus()
  const end = control.value.length
  if (control instanceof HTMLTextAreaElement || SELECTABLE.includes(control.type)) control.setSelectionRange(end, end)
}
