"use client"

import { Check, ChevronLeft, ChevronRight, Lock } from "lucide-react"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { Button } from "@/components/ui/button"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { scrollBehavior } from "@/lib/motion"
import { cn } from "@/lib/utils"

export type SyllabusStep = { id: string; title: string; done: boolean; locked: boolean; marks: ReactNode }

type SyllabusStepsProps = { steps: SyllabusStep[]; current: string; label: string; lockedHint: string; onOpen: (id: string) => void }

const NUMBERED = /^\s*(\d{1,2})\s*[.)-]\s+(?=\S)/

export const stepName = (title: string, index: number): { number: string; name: string } => {
  const found = NUMBERED.exec(title)
  return found ? { number: found[1]!, name: title.slice(found[0].length) } : { number: String(index + 1), name: title }
}

export function SyllabusSteps({ steps, current, label, lockedHint, onOpen }: SyllabusStepsProps) {
  const strip = useRef<HTMLDivElement>(null)
  const settled = useRef(false)
  const [more, setMore] = useState({ before: false, after: false })
  const position = steps.findIndex((step) => step.id === current)

  useEffect(() => {
    const element = strip.current
    if (!element) return
    const measure = (): void => {
      const before = element.scrollLeft > 1
      const after = element.scrollLeft + element.clientWidth < element.scrollWidth - 1
      setMore((known) => (known.before === before && known.after === after ? known : { before, after }))
    }
    element.addEventListener("scroll", measure, { passive: true })
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => {
      element.removeEventListener("scroll", measure)
      observer.disconnect()
    }
  }, [steps.length])

  const scrollTo = (left: number, behavior: ScrollBehavior): void => strip.current?.scrollTo?.({ left, behavior })

  useEffect(() => {
    const element = strip.current
    const step = element?.children[position]
    if (!element || !(step instanceof HTMLElement)) return
    const start = step.offsetLeft - step.offsetWidth
    const end = step.offsetLeft + step.offsetWidth * 2
    const behavior = settled.current ? scrollBehavior() : "auto"
    settled.current = true
    if (start < element.scrollLeft) scrollTo(Math.max(start, 0), behavior)
    else if (end > element.scrollLeft + element.clientWidth) scrollTo(end - element.clientWidth, behavior)
  }, [position])

  const turn = (direction: 1 | -1): void => {
    const element = strip.current
    if (element) scrollTo(element.scrollLeft + direction * element.clientWidth, scrollBehavior())
  }

  const arrow = (direction: 1 | -1, name: string, available: boolean): ReactNode =>
    more.before || more.after ? (
      <IconTooltip label={name}>
        <Button type="button" variant="outline" size="icon-sm" aria-label={name} className={cn("mt-1", !available && "invisible")} onClick={() => turn(direction)}>
          {direction === 1 ? <ChevronRight aria-hidden="true" /> : <ChevronLeft aria-hidden="true" />}
        </Button>
      </IconTooltip>
    ) : null

  return (
    <Tabs value={current} onValueChange={onOpen} className="@container flex-row items-start gap-2 px-4 pt-4 pb-3">
      {arrow(-1, "Secciones anteriores", more.before)}
      <TabsList ref={strip} variant="steps" aria-label={label} className="relative isolate min-w-0 flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain scrollbar-none">
        {steps.map((step, index) => {
          const { number, name } = stepName(step.title, index)
          const selected = step.id === current
          const trigger = (
            <TabsTrigger
              value={step.id}
              id={`section-tab-${step.id}`}
              aria-controls={selected ? `section-${step.id}` : undefined}
              disabled={step.locked}
              data-locked={step.locked ? "" : undefined}
              data-done={step.done ? "" : undefined}
            >
              <span
                data-step-number=""
                aria-hidden="true"
                className={cn(
                  "relative flex size-8 shrink-0 items-center justify-center rounded-full border bg-card text-sm font-semibold tabular-nums outline-ring group-focus-visible/step:outline-2 group-focus-visible/step:outline-offset-2",
                  selected ? "border-primary bg-primary text-primary-foreground" : step.done ? "border-primary text-primary" : step.locked ? "border-border" : "border-input text-foreground",
                )}
              >
                {step.done && !selected ? <Check /> : number}
                {step.locked ? (
                  <span data-step-lock="" className="absolute -right-2.5 -bottom-1.5 flex size-5 items-center justify-center rounded-full border bg-muted text-muted-foreground">
                    <Lock className="size-3" />
                  </span>
                ) : null}
              </span>
              <span data-step-name="" aria-hidden="true" className="line-clamp-2 text-sm">
                {name}
              </span>
              <span className="sr-only">{step.title}</span>
              {step.done ? <span className="sr-only"> (completa)</span> : null}
              {step.locked ? <span className="sr-only"> (bloqueada: {lockedHint})</span> : null}
              <span className="absolute top-0 left-[calc(50%+0.5rem)] z-10 flex gap-0.5">{step.marks}</span>
            </TabsTrigger>
          )
          return (
            <div key={step.id} role="presentation" data-step="" className="relative flex shrink-0 grow basis-1/2 snap-start @lg:basis-1/3 @2xl:basis-1/4 @min-[52rem]:basis-1/5 @min-[66rem]:basis-1/6">
              {index > 0 ? <span aria-hidden="true" className={cn("absolute top-5 right-[calc(50%+1rem)] left-[calc(-50%+1rem)] h-px", steps[index - 1]!.done ? "bg-primary" : "bg-input")} /> : null}
              {step.locked ? (
                <IconTooltip label={lockedHint}>
                  <span className="flex w-full cursor-not-allowed">{trigger}</span>
                </IconTooltip>
              ) : (
                trigger
              )}
            </div>
          )
        })}
      </TabsList>
      {arrow(1, "Más secciones", more.after)}
    </Tabs>
  )
}
