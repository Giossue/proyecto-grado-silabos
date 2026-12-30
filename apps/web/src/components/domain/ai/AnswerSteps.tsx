"use client"

import { CircleAlert, CircleCheck } from "lucide-react"
import { useEffect, useState } from "react"
import type { AssistantStep } from "@/api/teacherAssistant"
import { Spinner } from "@/components/ui/spinner"
import { Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceDescription, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace"

type ToolText = { place: string; done: string; failed: string }

const TOOLS: Record<string, ToolText> = {
  leer_campos: { place: "el sílabo", done: "Leo lo que escribiste en el sílabo", failed: "No pude leer el sílabo" },
  leer_malla: { place: "la malla", done: "Reviso la malla", failed: "No pude revisar la malla" },
  ver_indice_documentos: { place: "los documentos de apoyo", done: "Reviso el índice de los documentos de apoyo", failed: "No pude revisar el índice de los documentos de apoyo" },
  leer_documento: { place: "los documentos de apoyo", done: "Leo los documentos de apoyo", failed: "No pude leer los documentos de apoyo" },
  buscar_en_sitios_confiables: { place: "internet", done: "Busco en internet", failed: "No pude buscar en internet" },
  leer_sitio_web: { place: "internet", done: "Leo páginas de internet", failed: "No pude leer páginas de internet" },
  ver_fichas: { place: "los documentos de apoyo", done: "Reviso las fichas de los documentos de apoyo", failed: "No pude revisar las fichas de los documentos de apoyo" },
  ver_tablas: { place: "los documentos de apoyo", done: "Abro las tablas de los documentos de apoyo", failed: "No pude abrir las tablas de los documentos de apoyo" },
  leer_documentos: { place: "los documentos de apoyo", done: "Leo los documentos de apoyo", failed: "No pude leer los documentos de apoyo" },
  buscar_en_internet: { place: "internet", done: "Busco en internet", failed: "No pude buscar en internet" },
  leer_pagina: { place: "internet", done: "Leo páginas de internet", failed: "No pude leer páginas de internet" },
}

const SEARCHES = ["buscar_en_sitios_confiables", "buscar_en_internet"]
const PREPARING = "Preparando la respuesta"

type KnownStep = AssistantStep & { text: ToolText }

const listed = new Intl.ListFormat("es", { type: "conjunction" })

function summaryOf(steps: KnownStep[]): { title: string; failed: boolean } {
  const done = steps.filter(({ ok }) => ok)
  const failed = done.length === 0
  const places = listed.format(new Set((failed ? steps : done).map(({ text }) => text.place)))
  return { title: `${failed ? "No pude consultar" : "Consulto"} ${places}`, failed }
}

const detailOf = ({ tool, detail }: AssistantStep): string => detail.map((text) => (SEARCHES.includes(tool) ? `«${text}»` : text)).join(" · ")

const StatusIcon = ({ failed }: { failed: boolean }) => <TraceIcon className="mt-0.5">{failed ? <CircleAlert /> : <CircleCheck />}</TraceIcon>

function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  return <TraceDescription aria-hidden="true" className="text-muted-foreground">{Math.max(0, Math.floor((now - Date.parse(since)) / 1000))} s</TraceDescription>
}

function Step({ step }: { step: KnownStep }) {
  const detail = detailOf(step)
  return (
    <li className="flex flex-col gap-0.5">
      <TraceLine status={step.ok ? undefined : "error"} className="items-start">
        <StatusIcon failed={!step.ok} />
        <TraceTitle className="whitespace-normal">{step.ok ? step.text.done : step.text.failed}</TraceTitle>
      </TraceLine>
      {detail ? <p className="pl-6 text-xs">{detail}</p> : null}
    </li>
  )
}

export function AnswerSteps({ steps, since = null }: { steps: AssistantStep[]; since?: string | null }) {
  const [open, setOpen] = useState<boolean>()
  const running = since !== null
  const known = steps.flatMap((step): KnownStep[] => (step.tool in TOOLS ? [{ ...step, text: TOOLS[step.tool]! }] : []))
  if (!running && known.length === 0) return null
  const expandable = running ? known.length > 0 : known.length > 1 || known.some(({ detail }) => detail.length > 0)

  const summary = running ? null : summaryOf(known)
  const line = summary ? (
    <TraceLine status={summary.failed ? "error" : undefined} className="items-start">
      <StatusIcon failed={summary.failed} />
      <TraceTitle className="whitespace-normal">{summary.title}</TraceTitle>
    </TraceLine>
  ) : (
    <TraceLine status="running">
      <TraceIcon>
        <Spinner />
      </TraceIcon>
      <TraceTitle>{PREPARING}</TraceTitle>
      {since === null ? null : <Elapsed since={since} />}
    </TraceLine>
  )

  return (
    <div data-answer-steps="">
      {running ? <p role="status" className="sr-only">{PREPARING}</p> : null}
      <Trace>
        {expandable ? (
          <TraceCollapsible open={open ?? running} onOpenChange={setOpen}>
            <TraceCollapsibleTrigger>{line}</TraceCollapsibleTrigger>
            <TraceCollapsibleContent>
              <ul className="flex flex-col gap-2" aria-label="Lo que consulto">
                {known.map((step) => (
                  <Step key={step.tool} step={step} />
                ))}
              </ul>
            </TraceCollapsibleContent>
          </TraceCollapsible>
        ) : (
          line
        )}
      </Trace>
    </div>
  )
}
