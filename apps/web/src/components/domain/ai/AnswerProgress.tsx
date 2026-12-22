"use client"

import { Check } from "lucide-react"
import { useEffect, useState } from "react"

/** What the teacher reads for each tool the assistant already used. */
export const PROGRESS_LABELS: Record<string, string> = {
  leer_campos: "Leyó lo que escribió en el sílabo",
  leer_malla: "Revisó la malla",
  leer_documentos: "Leyó completos los documentos de apoyo",
  buscar_en_documentos: "Buscó en los documentos de apoyo",
  ver_indice_documento: "Revisó el índice de los documentos de apoyo",
  leer_paginas_documento: "Leyó páginas de los documentos de apoyo",
  buscar_en_internet: "Buscó en internet",
  leer_pagina: "Leyó páginas de internet",
}

const secondsSince = (createdAt: string, now: number): number => Math.max(0, Math.floor((now - Date.parse(createdAt)) / 1000))

/** While an answer is prepared: animated dots, the time it has taken and the steps already done, so it never looks stuck. */
export function AnswerProgress({ createdAt, progress }: { createdAt: string; progress: string[] }) {
  const [now, setNow] = useState(() => Date.now())
  const done = [...new Set(progress)].filter((tool) => tool in PROGRESS_LABELS)

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="flex flex-col gap-2 text-sm text-muted-foreground" data-answer-progress="">
      {done.length > 0 ? (
        <ul className="flex flex-col gap-1" aria-label="Lo que ya hizo">
          {done.map((tool) => (
            <li key={tool} className="flex items-center gap-2">
              <Check className="size-4 shrink-0 text-success" aria-hidden="true" />
              {PROGRESS_LABELS[tool]}
            </li>
          ))}
        </ul>
      ) : null}
      <p role="status" className="flex items-center gap-2">
        <span className="flex items-center gap-1" aria-hidden="true">
          <span className="size-1.5 animate-bounce rounded-full motion-reduce:animate-none bg-current [animation-delay:-0.3s]" />
          <span className="size-1.5 animate-bounce rounded-full motion-reduce:animate-none bg-current [animation-delay:-0.15s]" />
          <span className="size-1.5 animate-bounce rounded-full motion-reduce:animate-none bg-current" />
        </span>
        Preparando la respuesta…
        <span className="tabular-nums" aria-hidden="true">
          {secondsSince(createdAt, now)} s
        </span>
      </p>
    </div>
  )
}
