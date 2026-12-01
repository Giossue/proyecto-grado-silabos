"use client"

import { useEffect } from "react"
import { Minus, PersonStanding, Plus, RefreshCw, Type, UnfoldHorizontal, Volume2, WandSparkles, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { ACCESSIBILITY_SHORTCUTS, useAccessibility, type AccessibilityShortcut, type AccessibilityTheme } from "@/composables/useAccessibility"
import { MAX_FONT_SCALE, MIN_FONT_SCALE } from "@/lib/accessibilityPreferences"
import { useSignal } from "@/lib/signal"
import { accessibilityAnnouncement, accessibilityPanelOpen } from "@/state/accessibilityPanel"

const colors: { value: AccessibilityTheme; label: string; swatch: string }[] = [
  { value: "deuteranopia", label: "Deuteranopia", swatch: "oklch(69.6% 0.17 162.48)" },
  { value: "protanopia", label: "Protanopia", swatch: "oklch(64.5% 0.246 16.439)" },
  { value: "tritanopia", label: "Tritanopia", swatch: "oklch(68.5% 0.169 237.323)" },
  { value: "high-contrast", label: "Alto contraste", swatch: "var(--foreground)" },
]

const toggles = [
  { key: "readingMode", label: "Fuente legible", icon: Type, shortcut: "toggleReadingMode" },
  { key: "textSpacing", label: "Texto espaciado", icon: UnfoldHorizontal, shortcut: "toggleTextSpacing" },
  { key: "reduceEffects", label: "Reducir efectos", icon: WandSparkles, shortcut: "toggleReduceEffects" },
] as const

const itemClassName = "min-h-10 gap-3 py-2 pr-8 pl-2.5"
const checkboxClassName = `${itemClassName} data-[state=checked]:bg-accent/60 data-[state=checked]:font-semibold [&>span:first-child]:right-2.5 [&>span:first-child]:left-auto`
const labelClassName = "flex items-center justify-between gap-2 pt-1 pr-8 pb-2 pl-2.5 text-[0.6875rem] font-semibold tracking-wide uppercase"
const keyClassName = "inline-flex h-5 min-w-5 items-center justify-center rounded-sm border border-border bg-background px-1.5 font-sans text-[0.6875rem] font-medium text-muted-foreground shadow-[0_1px_0_var(--border)]"

function ShortcutKeys({ action }: { action: AccessibilityShortcut }) {
  const { label } = ACCESSIBILITY_SHORTCUTS[action]

  return (
    <span aria-hidden="true" className="ml-auto inline-flex items-center gap-0.5 font-normal tracking-normal normal-case">
      <kbd className={keyClassName}>Alt</kbd>
      <span className="text-[0.625rem] leading-none text-muted-foreground">+</span>
      <kbd className={`${keyClassName} w-6`}>{label}</kbd>
    </span>
  )
}

function Row({ icon: Icon, label, action }: { icon: LucideIcon; label: string; action: AccessibilityShortcut }) {
  return (
    <>
      <Icon aria-hidden="true" />
      <span data-label="" className="flex-1 font-medium">{label}</span>
      <ShortcutKeys action={action} />
    </>
  )
}

const keepOpen = (event: Event): void => {
  event.preventDefault()
}

export function AccessibilityToolbar({ inHeader = false }: { inHeader?: boolean }) {
  const { settings, update, reset, changeFontScale, toggleSpeech } = useAccessibility()
  const open = useSignal(accessibilityPanelOpen)
  const announcement = useSignal(accessibilityAnnouncement)
  useEffect(() => {
    accessibilityPanelOpen.value = false
    return () => { accessibilityPanelOpen.value = false }
  }, [])
  const checkbox = (action: AccessibilityShortcut) => ({
    className: checkboxClassName,
    onSelect: keepOpen,
    "aria-keyshortcuts": ACCESSIBILITY_SHORTCUTS[action].aria,
  })

  return (
    <>
      <DropdownMenu open={open} onOpenChange={(value) => { accessibilityPanelOpen.value = value }}>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                {inHeader ? (
                  <Button type="button" variant={open ? "secondary" : "ghost"} size="icon-sm" data-header-accessibility="" className="sm:rounded-full max-sm:h-12 max-sm:w-auto max-sm:min-w-16 max-sm:flex-col max-sm:gap-0.5 max-sm:px-3 max-sm:order-1 [&_svg]:max-sm:size-5" aria-label="Abrir preferencias de accesibilidad" aria-keyshortcuts={ACCESSIBILITY_SHORTCUTS.toggleMenu.aria}>
                    <PersonStanding aria-hidden="true" />
                    <span className="text-xs font-medium sm:hidden" aria-hidden="true">Accesibilidad</span>
                  </Button>
                ) : (
                  <Button type="button" size="icon" data-floating-tool="" data-accessibility-trigger="" className="absolute right-4 bottom-4 z-40 size-12 rounded-full shadow-menu max-sm:fixed max-sm:scroll-lock-offset max-sm:left-4 max-sm:bottom-[calc(var(--page-mobile-actions-bottom)+3.75rem)]" aria-label="Abrir preferencias de accesibilidad" aria-keyshortcuts={ACCESSIBILITY_SHORTCUTS.toggleMenu.aria}>
                    <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-full border-2 border-current">
                      <PersonStanding className="size-5" />
                    </span>
                  </Button>
                )}
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side={inHeader ? "bottom" : "left"}>Accesibilidad <span aria-hidden="true">Alt + {ACCESSIBILITY_SHORTCUTS.toggleMenu.label}</span></TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <DropdownMenuContent side={inHeader ? "bottom" : "top"} align="end" collisionPadding={8} aria-label="Preferencias de accesibilidad" aria-labelledby={undefined} className="max-h-[min(80vh,36rem,var(--radix-dropdown-menu-content-available-height))] w-84 max-w-[calc(100vw-1rem)] p-2">
          <DropdownMenuGroup>
            <DropdownMenuLabel className={labelClassName}>Tamaño del texto<span className="font-medium tracking-normal normal-case">{Math.round(settings.fontScale * 100)}%</span></DropdownMenuLabel>
            <DropdownMenuItem className={itemClassName} disabled={settings.fontScale <= MIN_FONT_SCALE} onSelect={(event) => { keepOpen(event); changeFontScale(-1) }} aria-keyshortcuts={ACCESSIBILITY_SHORTCUTS.decreaseText.aria}>
              <Row icon={Minus} label="Reducir texto" action="decreaseText" />
            </DropdownMenuItem>
            <DropdownMenuItem className={itemClassName} disabled={settings.fontScale >= MAX_FONT_SCALE} onSelect={(event) => { keepOpen(event); changeFontScale(1) }} aria-keyshortcuts={ACCESSIBILITY_SHORTCUTS.increaseText.aria}>
              <Row icon={Plus} label="Aumentar texto" action="increaseText" />
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel className={labelClassName}>Colores<ShortcutKeys action="cycleTheme" /></DropdownMenuLabel>
            {colors.map((color) => (
              <DropdownMenuCheckboxItem key={color.value} {...checkbox("cycleTheme")} className={`${checkboxClassName} min-h-9 py-1.5`} checked={settings.theme === color.value} onCheckedChange={(checked) => update({ theme: checked ? color.value : "default" })}>
                <span aria-hidden="true" className="size-2.5 rounded-full ring-1 ring-foreground/20 ring-inset" style={{ backgroundColor: color.swatch }} />
                <span data-label="" className="flex-1">{color.label}</span>
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          {toggles.map((toggle) => (
            <DropdownMenuCheckboxItem key={toggle.key} {...checkbox(toggle.shortcut)} checked={settings[toggle.key]} onCheckedChange={(checked) => update({ [toggle.key]: checked })}>
              <Row icon={toggle.icon} label={toggle.label} action={toggle.shortcut} />
            </DropdownMenuCheckboxItem>
          ))}
          <DropdownMenuCheckboxItem {...checkbox("toggleSpeech")} checked={settings.speech} onCheckedChange={toggleSpeech}>
            <Row icon={Volume2} label="Lectura de texto" action="toggleSpeech" />
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className={itemClassName} onSelect={reset} aria-keyshortcuts={ACCESSIBILITY_SHORTCUTS.reset.aria}>
            <Row icon={RefreshCw} label="Restablecer" action="reset" />
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <span role="status" aria-live="polite" className="sr-only">{announcement}</span>
    </>
  )
}
