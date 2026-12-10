"use client"

import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from "react"
import type { TemplatePayload, TemplateSectionPayload } from "@/api/template"
import { TemplateFieldContent } from "@/components/domain/configuration/TemplateFieldContent"
import { paginateSheet } from "@/components/domain/configuration/templatePagination"
import { documentTextStyles, layoutStyle, sheetPixels, type DocumentLayout } from "@/lib/documentLayout"
import { cn } from "@/lib/utils"
import type { DocumentStyle } from "@silabos/shared/lib/blocks/types"
import { drawnInDocument } from "@silabos/shared/lib/teacherFormation"

type Sheet = { landscape: boolean; sections: TemplateSectionPayload[] }

export type TemplateFormPreviewProps = {
  sections: TemplateSectionPayload[]
  title: string
  style: DocumentStyle | null
  layout: DocumentLayout
  logos?: TemplatePayload["logos"]
  variables?: TemplatePayload["variables"]
  of?: string
  selectedId?: string | null
  onPickField?: (fieldId: string) => void
}

const PARAGRAPH_SPACING = "[&_.free-text-content>p]:mb-(--document-paragraph-spacing)!"

const sheetsOf = (sections: TemplateSectionPayload[]): Sheet[] => {
  const sheets: Sheet[] = []
  for (const section of sections) {
    const landscape = section.orientation === "landscape"
    const last = sheets.at(-1)
    if (last && last.landscape === landscape) last.sections.push(section)
    else sheets.push({ landscape, sections: [section] })
  }
  return sheets.length ? sheets : [{ landscape: false, sections: [] }]
}

export function TemplateFormPreview({ sections, title, style, layout, logos, variables, of = "la vista previa", selectedId = null, onPickField }: TemplateFormPreviewProps) {
  const area = useRef<HTMLDivElement | null>(null)
  const [available, setAvailable] = useState(0)
  const sheets = sheetsOf(sections)
  const text = documentTextStyles(style)
  const pixels = sheetPixels(style)
  const scale = (landscape: boolean): number => (available > 0 ? Math.min(1, available / (landscape ? pixels.landscape : pixels.portrait)) : 1)

  const paginate = (): void => {
    area.current?.querySelectorAll<HTMLElement>("[data-sheet]").forEach((sheet) => paginateSheet(sheet, sheet.dataset.orientation === "landscape", style))
  }
  const paginateNow = useEffectEvent(paginate)

  useEffect(() => {
    const element = area.current
    if (!element) return
    let active = true
    paginateNow()
    void document.fonts?.ready.then(() => {
      if (active) paginateNow()
    })
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
      setAvailable(element.clientWidth)
      paginateNow()
    })
    observer?.observe(element)
    return () => {
      active = false
      observer?.disconnect()
    }
  }, [sections, style])

  return (
    <div ref={area} className="flex min-w-0 flex-col gap-4" data-form-preview>
      {sheets.map((sheet, sheetIndex) => (
        <div key={sheetIndex} className="min-w-0 overflow-x-auto" tabIndex={0} role="region" aria-label={`Hoja ${sheetIndex + 1} de ${of} con desplazamiento horizontal`}>
          <article
            data-sheet
            data-preview="true"
            data-orientation={sheet.landscape ? "landscape" : "portrait"}
            style={{ zoom: scale(sheet.landscape), ...layoutStyle(layout, style), ...text.body } as CSSProperties}
            className={cn("template-sheet relative shadow-none", sheet.landscape && "template-sheet--landscape", style && PARAGRAPH_SPACING)}
          >
            <div data-sheet-content className="flex flex-col gap-6">
              {sheetIndex === 0 ? (
                <header className="flex flex-col gap-3">
                  {logos ? (
                    <div className="flex items-center justify-between gap-4">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={logos.institution} alt="Logo de la universidad" className="h-12 w-auto object-contain" onLoad={paginate} />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={logos.faculty} alt="Logo de la facultad" className="h-12 w-auto object-contain" onLoad={paginate} />
                    </div>
                  ) : null}
                  <div className="flex items-center justify-center px-2 py-1">
                    <h2 className="template-sheet-title" style={text.title}>{title}</h2>
                  </div>
                </header>
              ) : null}
              {sheet.sections.map((section) => (
                <section key={section.id} data-section={section.id} className="flex min-w-0 flex-col gap-3">
                  <h3 className="font-bold" style={text.section}>{section.title}</h3>
                  <ol className="flex flex-col gap-3">
                    {section.fields.filter(drawnInDocument).map((field) => (
                      <li
                        key={field.id}
                        data-field={field.id}
                        data-picked={selectedId === field.id || undefined}
                        className={cn("min-w-0 px-2 py-1", onPickField && "cursor-pointer rounded-sm outline-offset-2 hover:outline hover:outline-2 hover:outline-ring/50", selectedId === field.id && "outline outline-2 outline-ring")}
                        onClick={onPickField ? () => onPickField(field.id) : undefined}
                      >
                        <TemplateFieldContent field={field} variables={variables} preview />
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
            </div>
          </article>
        </div>
      ))}
    </div>
  )
}
