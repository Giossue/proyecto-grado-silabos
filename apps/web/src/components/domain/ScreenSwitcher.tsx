"use client"

import type { LucideIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useLayoutEffect, useRef } from "react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { PHONE, useMediaQuery } from "@/hooks/useMediaQuery"

export type SwitchableScreen<Value extends string = string> = { value: Value; label: string; icon: LucideIcon; href: string }

type ScreenSwitcherProps = { label: string; screens: SwitchableScreen[]; current: string }

function useScreen({ screens, current }: Pick<ScreenSwitcherProps, "screens" | "current">): (value: string) => void {
  const router = useRouter()

  return (value) => {
    const screen = screens.find((item) => item.value === value)
    if (screen && screen.value !== current) router.push(screen.href)
  }
}

function ScreenPicker(props: ScreenSwitcherProps) {
  const go = useScreen(props)

  return (
    <Select value={props.current} onValueChange={go}>
      <SelectTrigger aria-label={props.label} className="w-full bg-card">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {props.screens.map(({ value, label, icon: Icon }) => (
          <SelectItem key={value} value={value}>
            <Icon aria-hidden="true" />
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function ScreenTabs({ label: name, screens, current }: ScreenSwitcherProps) {
  const go = useScreen({ screens, current })
  const scroller = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const strip = scroller.current
    const chosen = strip?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!strip || !chosen) return
    const [outer, inner] = [strip.getBoundingClientRect(), chosen.getBoundingClientRect()]
    if (inner.left >= outer.left && inner.right <= outer.right) return
    strip.scrollLeft += inner.left - outer.left - (outer.width - inner.width) / 2
  }, [current])

  return (
    <Tabs value={current} onValueChange={go}>
      <div ref={scroller} data-career-strip className="-mx-6 -my-1 overflow-x-auto overscroll-x-contain px-6 py-1 [scrollbar-width:none]">
        <TabsList className="w-max justify-start" aria-label={name}>
          {screens.map(({ value, label, icon: Icon }) => (
            <TabsTrigger key={value} value={value} aria-controls={undefined} className="flex-none gap-2 px-3">
              <Icon aria-hidden="true" />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
    </Tabs>
  )
}

/** Va en `switcher` de `PageFrame`, entre «Volver» y el título: pestañas, o un desplegable en celular. */
export function ScreenSwitcher(props: ScreenSwitcherProps) {
  return useMediaQuery(PHONE) ? <ScreenPicker {...props} /> : <ScreenTabs {...props} />
}
