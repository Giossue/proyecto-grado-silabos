"use client"

import { ArrowLeft } from "lucide-react"
import type { Ref } from "react"
import type { TeacherAssistantSource } from "@/api/teacherAssistant"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"

export const pagesLabel = (count: number): string => (count === 1 ? "1 página web" : `${count} páginas web`)

const safeUrl = (url: string): string | null => (/^https:\/\//i.test(url) ? url : null)

type CitationProps = { source: TeacherAssistantSource; onOpen: () => void }

/** Number, site, title (a link when the address is https) and summary of one page. */
function SourceDetails({ source }: { source: TeacherAssistantSource }) {
  const url = safeUrl(source.url)
  const title = source.title || source.site
  return (
    <>
      <p className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="neutral" className="h-4 min-w-4 px-1 text-[0.625rem]" data-source-number="">
          {source.n}
        </Badge>
        <span className="truncate" data-source-site="">
          {source.site}
        </span>
      </p>
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className="w-fit font-medium break-words text-primary-readable underline-offset-4 hover:underline">
          {title}
          <span className="sr-only"> (se abre en otra pestaña)</span>
        </a>
      ) : (
        <p className="font-medium break-words">{title}</p>
      )}
      {source.summary ? <p className="line-clamp-3 text-sm text-muted-foreground">{source.summary}</p> : null}
    </>
  )
}

export function SourceCitation({ source, onOpen }: CitationProps) {
  return (
    <sup className="ms-0.5 leading-none">
      <HoverCard openDelay={200} closeDelay={200}>
        <HoverCardTrigger asChild>
          <Badge asChild variant="neutral" className="h-4 min-w-4 cursor-pointer px-1 text-[0.625rem] hover:text-foreground">
            <button type="button" aria-label={`Página ${source.n}: ${source.site}`} onClick={onOpen}>
              {source.n}
            </button>
          </Badge>
        </HoverCardTrigger>
        <HoverCardContent side="top" className="flex w-72 flex-col gap-1 text-sm" data-source-card="">
          <SourceDetails source={source} />
        </HoverCardContent>
      </HoverCard>
    </sup>
  )
}

type TeacherSourcesProps = { sources: TeacherAssistantSource[]; headingRef: Ref<HTMLHeadingElement>; onBack: () => void }

export function TeacherSources({ sources, headingRef, onBack }: TeacherSourcesProps) {
  return (
    <section data-search-results="" aria-labelledby="teacher-assistant-sources-title" className="absolute inset-0 flex flex-col bg-card">
      <div className="flex shrink-0 items-center gap-3 border-b px-4 py-3">
        <h3 id="teacher-assistant-sources-title" ref={headingRef} tabIndex={-1} className="min-w-0 flex-1 font-medium outline-hidden">
          Resultados de búsqueda
        </h3>
        <Button type="button" variant="outline" size="sm" onClick={onBack}>
          <ArrowLeft data-icon="inline-start" aria-hidden="true" />
          Volver al chat
        </Button>
      </div>
      <ol className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
        {sources.map((source) => (
          <li key={source.n} className="flex min-w-0 flex-col gap-1">
            <SourceDetails source={source} />
          </li>
        ))}
      </ol>
    </section>
  )
}
