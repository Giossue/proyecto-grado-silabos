"use client"

import "./ReviewPdfViewer.css"
import { MessageSquarePlus } from "lucide-react"
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask, TextLayer } from "pdfjs-dist"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { NativePdf } from "@/components/domain/DocumentPdf"
import { Button } from "@/components/ui/button"

export type PdfRect = { x: number; y: number; width: number; height: number }

export type PdfSelection = { text: string; page: number; rects: PdfRect[] }

export type PdfMark = { id: string; page: number; rects: PdfRect[]; label: string }

type Pending = PdfSelection & { left: number; top: number }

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

const pageOf = (node: Node | null): HTMLElement | null => (node instanceof Element ? node : (node?.parentElement ?? null))?.closest<HTMLElement>("[data-pdf-page]") ?? null

const rounded = (value: number): number => Math.round(value * 1000) / 1000

function selectionRects(range: Range, page: HTMLElement): PdfRect[] {
  const bounds = page.getBoundingClientRect()
  const seen = new Set<string>()
  const rects: PdfRect[] = []
  for (const rect of range.getClientRects()) {
    if (rect.width < 1 || rect.height < 1 || rect.height > bounds.height / 8) continue
    const shaped = { x: rounded((rect.left - bounds.left) / bounds.width), y: rounded((rect.top - bounds.top) / bounds.height), width: rounded(rect.width / bounds.width), height: rounded(rect.height / bounds.height) }
    const key = `${shaped.x}:${shaped.y}:${shaped.width}:${shaped.height}`
    if (seen.has(key)) continue
    seen.add(key)
    rects.push(shaped)
  }
  return rects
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
  marks: PdfMark[]
  loading: ReactNode
  onComment: (selection: PdfSelection) => void
  onOpenMark: (id: string) => void
}

export function ReviewPdfViewer({ pdf, title, marks, loading, onComment, onOpenMark }: ReviewPdfViewerProps) {
  const box = useRef<HTMLDivElement>(null)
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [failed, setFailed] = useState(false)
  const [width, setWidth] = useState(0)
  const [pending, setPending] = useState<Pending | null>(null)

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
    const element = box.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(0, Math.floor((entry?.contentRect.width ?? 0) - PAGE_GAP * 2))))
    observer.observe(element)
    return () => observer.disconnect()
  }, [doc])

  const readSelection = useCallback((): void => {
    const selection = document.getSelection()
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      setPending(null)
      return
    }
    const range = selection.getRangeAt(0)
    const page = pageOf(range.startContainer)
    if (!page || pageOf(range.endContainer) !== page || !box.current?.contains(page)) {
      setPending(null)
      return
    }
    const rects = selectionRects(range, page)
    const last = rects.at(-1)
    const text = selection.toString()
    if (!last || text.trim() === "") {
      setPending(null)
      return
    }
    setPending({ text, page: Number(page.dataset.pdfPage), rects, left: last.x + last.width, top: last.y + last.height })
  }, [])

  useEffect(() => {
    const clear = (): void => {
      if (document.getSelection()?.isCollapsed) setPending(null)
    }
    document.addEventListener("selectionchange", clear)
    return () => document.removeEventListener("selectionchange", clear)
  }, [])

  if (failed) return <NativePdf pdf={pdf} title={title} toolbar />
  if (!doc) return loading

  const comment = (): void => {
    if (!pending) return
    onComment({ text: pending.text, page: pending.page, rects: pending.rects })
    document.getSelection()?.removeAllRanges()
    setPending(null)
  }

  return (
    <div
      ref={box}
      role="document"
      aria-label={title}
      data-review-pdf=""
      className="review-pdf h-[calc(100dvh-8rem)] min-h-120 w-full overflow-auto rounded-lg border bg-muted"
      onPointerUp={() => window.setTimeout(readSelection, 0)}
      onKeyUp={readSelection}
    >
      <div className="flex flex-col" style={{ gap: PAGE_GAP, padding: PAGE_GAP }}>
        {width > 0
          ? Array.from({ length: doc.numPages }, (_, index) => index + 1).map((number) => (
              <PdfPage key={number} doc={doc} number={number} width={width}>
                {marks
                  .filter((mark) => mark.page === number)
                  .flatMap((mark) =>
                    mark.rects.map((rect, index) => (
                      <button
                        key={`${mark.id}-${index}`}
                        type="button"
                        tabIndex={index === 0 ? 0 : -1}
                        aria-label={mark.label}
                        title={mark.label}
                        data-review-mark={mark.id}
                        className="absolute z-2 cursor-pointer rounded-[2px] bg-warning/40 mix-blend-multiply transition-interactive hover:bg-warning/60 focus-visible:outline-2 focus-visible:outline-ring"
                        style={{ left: percent(rect.x), top: percent(rect.y), width: percent(rect.width), height: percent(rect.height) }}
                        onClick={() => onOpenMark(mark.id)}
                      />
                    )),
                  )}
                {pending?.page === number ? (
                  <Button
                    type="button"
                    size="sm"
                    className="absolute z-3 -translate-x-full shadow-md"
                    style={{ left: percent(Math.max(pending.left, 0.15)), top: `calc(${percent(pending.top)} + 4px)` }}
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={comment}
                  >
                    <MessageSquarePlus data-icon="inline-start" aria-hidden="true" />
                    Comentar
                  </Button>
                ) : null}
              </PdfPage>
            ))
          : null}
      </div>
    </div>
  )
}
