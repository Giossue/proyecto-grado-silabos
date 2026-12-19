"use client"

import { ListPlus } from "lucide-react"
import { useRef, useState, type FocusEvent, type ReactNode, type Ref } from "react"
import { OPTION_GROUP_FALLBACK, type OptionGroup } from "@silabos/shared/lib/optionBank"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

type TextControl = HTMLInputElement | HTMLTextAreaElement

export const insertAtSelection = (value: string, start: number, end: number, text: string): { value: string; caret: number } => {
  const before = value.slice(0, start)
  const last = before.slice(-1)
  const piece = last !== "" && !/\s/u.test(last) ? ` ${text}` : text
  return { value: `${before}${piece}${value.slice(end)}`, caret: start + piece.length }
}

export function useFocusWithin() {
  const [focused, setFocused] = useState(false)
  return {
    focused,
    focusProps: {
      onFocus: (): void => setFocused(true),
      onBlur: (event: FocusEvent<HTMLElement>): void => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false)
      },
    },
  }
}

type OptionsButtonProps = {
  groups: readonly OptionGroup[]
  focused: boolean
  onPick: (text: string) => void
  onReturn?: () => void
  className?: string
}

export function OptionsButton({ groups, focused, onPick, onReturn, className }: OptionsButtonProps) {
  const [open, setOpen] = useState(false)
  const escaped = useRef(false)
  if (groups.length === 0 || (!focused && !open)) return null
  const labelled = groups.length > 1
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-options-button=""
          className={cn("absolute -top-3 right-1 z-10 h-6 bg-popover px-2 text-xs shadow-surface", className)}
          onMouseDown={(event) => event.preventDefault()}
        >
          <ListPlus data-icon="inline-start" aria-hidden="true" />
          Opciones
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label="Opciones para pegar"
        className="flex max-h-72 w-80 flex-col gap-0.5 overflow-y-auto p-1.5"
        onEscapeKeyDown={() => {
          escaped.current = true
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (escaped.current) onReturn?.()
          escaped.current = false
        }}
      >
        <p className="px-2 py-1 text-xs text-muted-foreground">Clic para pegar en el cursor</p>
        {groups.map((group, index) => (
          <div key={`${index}-${group.name ?? ""}`} role="group" aria-label={labelled ? (group.name ?? OPTION_GROUP_FALLBACK) : undefined} className="flex flex-col gap-0.5">
            {labelled ? <p className="px-2 pt-2 text-xs font-medium text-muted-foreground">{group.name ?? OPTION_GROUP_FALLBACK}</p> : null}
            {group.options.map((text) => (
              <Button key={text} type="button" variant="ghost" size="sm" className="h-auto justify-start py-1.5 text-left font-normal whitespace-normal" onClick={() => onPick(text)}>
                {text}
              </Button>
            ))}
          </div>
        ))}
      </PopoverContent>
    </Popover>
  )
}

type OptionsFieldProps = {
  groups: readonly OptionGroup[]
  onPick: (text: string) => void
  onReturn?: () => void
  className?: string
  ref?: Ref<HTMLDivElement>
  children: ReactNode
}

export function OptionsField({ groups, onPick, onReturn, className, ref, children }: OptionsFieldProps) {
  const { focused, focusProps } = useFocusWithin()
  return (
    <div ref={ref} className={cn("relative min-w-0", className)} {...focusProps}>
      {children}
      <OptionsButton groups={groups} focused={focused} onPick={onPick} onReturn={onReturn} />
    </div>
  )
}

type TextOptionsFieldProps = {
  groups: readonly OptionGroup[]
  onValueChange: (value: string) => void
  className?: string
  children: ReactNode
}

export function TextOptionsField({ groups, onValueChange, className, children }: TextOptionsFieldProps) {
  const root = useRef<HTMLDivElement | null>(null)
  const control = (): TextControl | null => root.current?.querySelector<TextControl>("input, textarea") ?? null
  const pick = (text: string): void => {
    const element = control()
    if (!element) return
    const end = element.value.length
    const next = insertAtSelection(element.value, element.selectionStart ?? end, element.selectionEnd ?? end, text)
    onValueChange(next.value)
    window.setTimeout(() => control()?.setSelectionRange(next.caret, next.caret), 0)
  }
  return (
    <OptionsField ref={root} groups={groups} onPick={pick} onReturn={() => control()?.focus()} className={className}>
      {children}
    </OptionsField>
  )
}
