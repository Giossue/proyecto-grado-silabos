"use client"

import "./ReviewPdfViewer.css"
import { MessageSquarePlus, MessageSquareText } from "lucide-react"
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask, TextLayer } from "pdfjs-dist"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { NativePdf } from "@/components/domain/DocumentPdf"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { Button } from "@/components/ui/button"
import { placeFields, stackedSpots, type FieldSpot, type PdfTextItem, type ReviewField } from "@/lib/reviewQuotes"

type PdfJs = typeof import("pdfjs-dist")

let library: Promise<PdfJs> | null = null

const pdfJs = (): Promise<PdfJs> => {
  library ??= import("pdfjs-dist").then((module) => {
    module.GlobalWorkerOptions.workerPort = new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), { type: "module" })
    return module
  })
  return library
}

const PAGE_GAP = 16

async function pageTexts(doc: PDFDocumentProxy): Promise<PdfTextItem[][]> {
  const pages: PdfTextItem[][] = []
  for (let number = 1; number <= doc.numPages; number++) {
    const page = await doc.getPage(number)
    const viewport = page.getViewport({ scale: 1 })
    const content = await page.getTextContent()
    pages.push(
      content.items.flatMap((item) => {
        if (!("str" in item) || item.str.trim() === "") return []
        const [, baseline] = viewport.convertToViewportPoint(item.transform[4] ?? 0, item.transform[5] ?? 0)
        return [{ text: item.str, y: Math.max(0, ((baseline ?? 0) - item.height) / viewport.height) }]
      }),
    )
  }
  return pages
}

const percent = (value: number): string => `${value * 100}%`

function PdfPage({ doc, number, width, children }: { doc: PDFDocumentProxy; number: number; width: number; children?: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)

  useEffect(() => {
    let cancelled = false
    let task: RenderTask | null = null
    let layer: TextLayer | null = null
    void (async () => {
      const lib = await pdfJs()
      const page = await doc.getPage(number)
      if (cancelled || !canvas.current || !text.current) return
      const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width })
      const ratio = window.devicePixelRatio || 1
      canvas.current.width = Math.floor(viewport.width * ratio)
      canvas.current.height = Math.floor(viewport.height * ratio)
      setSize({ width: viewport.width, height: viewport.height })
      task = page.render({ canvas: canvas.current, viewport, transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0] })
      await task.promise
      if (cancelled || !text.current) return
      text.current.replaceChildren()
      text.current.style.setProperty("--total-scale-factor", String(viewport.scale))
      layer = new lib.TextLayer({ textContentSource: page.streamTextContent(), container: text.current, viewport })
      await layer.render()
    })().catch(() => undefined)
    return () => {
      cancelled = true
      task?.cancel()
      layer?.cancel()
    }
  }, [doc, number, width])

  return (
    <div
      data-pdf-page={number}
      className="relative mx-auto bg-white shadow-sm"
      style={{ width: size?.width ?? width, height: size?.height ?? width * 1.294 }}
    >
      <canvas ref={canvas} className="absolute inset-0 size-full" aria-hidden="true" />
      <div ref={text} className="textLayer" />
      {children}
    </div>
  )
}

type ReviewPdfViewerProps = {
  pdf: Blob
  title: string
  fields: Pick<ReviewField, "id" | "label" | "texts">[]
  commented: ReadonlySet<string>
  loading: ReactNode
  onOpenField: (id: string) => void
}

export function ReviewPdfViewer({ pdf, title, fields, commented, loading, onOpenField }: ReviewPdfViewerProps) {
  const box = useRef<HTMLDivElement>(null)
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [failed, setFailed] = useState(false)
  const [width, setWidth] = useState(0)
  const [spots, setSpots] = useState<Map<string, FieldSpot>>(() => new Map())

  useEffect(() => {
    let cancelled = false
    let task: PDFDocumentLoadingTask | null = null
    void (async () => {
      const lib = await pdfJs()
      const data = new Uint8Array(await pdf.arrayBuffer())
      if (cancelled) return
      task = lib.getDocument({ data })
      const loaded = await task.promise
      if (!cancelled) setDoc(loaded)
    })().catch(() => {
      if (!cancelled) setFailed(true)
    })
    return () => {
      cancelled = true
      setDoc(null)
      void task?.destroy()
    }
  }, [pdf])

  useEffect(() => {
    if (!doc) return
    let cancelled = false
    void pageTexts(doc)
      .then((pages) => {
        if (!cancelled) setSpots(placeFields(pages, fields))
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [doc, fields])

  useEffect(() => {
    const element = box.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(0, Math.floor((entry?.contentRect.width ?? 0) - PAGE_GAP * 2))))
    observer.observe(element)
    return () => observer.disconnect()
  }, [doc])

  const columns = stackedSpots(spots)

  if (failed) return <NativePdf pdf={pdf} title={title} toolbar />
  if (!doc) return loading

  return (
    <div ref={box} role="document" aria-label={title} data-review-pdf="" className="review-pdf h-[calc(100dvh-8rem)] min-h-120 w-full overflow-auto rounded-lg border bg-muted">
      <div className="flex flex-col" style={{ gap: PAGE_GAP, padding: PAGE_GAP }}>
        {width > 0
          ? Array.from({ length: doc.numPages }, (_, index) => index + 1).map((number) => (
              <PdfPage key={number} doc={doc} number={number} width={width}>
                {fields.map((field) => {
                  const spot = spots.get(field.id)
                  if (spot?.page !== number) return null
                  const done = commented.has(field.id)
                  const label = done ? `Comentario en «${field.label}»` : `Comentar «${field.label}»`
                  return (
                    <IconTooltip key={field.id} label={label} side="left">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        aria-label={label}
                        data-review-field={field.id}
                        data-commented={done || undefined}
                        className={`absolute z-2 ${done ? "border-warning bg-warning text-warning-foreground hover:bg-warning/90" : "border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 hover:text-primary"}`}
                        style={{ top: percent(spot.y), right: `calc(0.5rem + ${columns.get(field.id) ?? 0} * (var(--control-height-sm) + 0.25rem))` }}
                        onClick={() => onOpenField(field.id)}
                      >
                        {done ? <MessageSquareText aria-hidden="true" /> : <MessageSquarePlus aria-hidden="true" />}
                      </Button>
                    </IconTooltip>
                  )
                })}
              </PdfPage>
            ))
          : null}
      </div>
    </div>
  )
}
