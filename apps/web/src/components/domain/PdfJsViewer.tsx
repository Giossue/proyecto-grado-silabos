"use client"

import { MessageSquarePlus, MessageSquareText } from "lucide-react"
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { NativePdf } from "@/components/domain/NativePdf"
import { placeFields, stackedSpots, type FieldSpot, type PdfTextItem, type ReviewField } from "@/lib/reviewQuotes"

const VIEWER = "/pdfjs/web/viewer.html"

const VIEWER_STYLES = "/pdfjs/app.css"

const DAMAGED = "No se puede abrir el documento: el archivo está dañado o incompleto"

const EDITORS_OFF = -1

const NO_SIDEBAR = 0

const ICON_LAYER = "review-field-icons"

type TextItem = { str?: string; transform?: number[]; height?: number }

type PdfPage = {
  getViewport: (options: { scale: number }) => { height: number; convertToViewportPoint: (x: number, y: number) => number[] }
  getTextContent: () => Promise<{ items: TextItem[] }>
}

type PdfDocument = { numPages: number; getPage: (number: number) => Promise<PdfPage> }

type PageView = { div: HTMLElement; id: number }

type ViewerApp = {
  initializedPromise: Promise<void>
  open: (args: { data: Uint8Array; filename: string }) => Promise<void>
  pdfDocument: PdfDocument | null
  pdfViewer: { pagesCount: number; getPageView: (index: number) => PageView | undefined }
  eventBus: { on: (name: string, listener: (event: { source: PageView }) => void) => void; dispatch: (name: string, data: object) => void }
  viewsManager?: { active: number; switchView: (view: number) => void }
  updateZoom: (steps: number | null, scaleFactor: number | null, origin: number[]) => void
}

/** Las vistas de la barra lateral de pdf.js: 1 es «Páginas» y 2 «Esquema del documento». */
const PAGES_VIEW = 1
const OUTLINE_VIEW = 2

/**
 * Ctrl + rueda del ratón: pdf.js daba unos 3 pasos de 10 % por cada muesca (cerca de +30 %). Aquí una muesca acerca o aleja un 10 %.
 * El pellizco del panel táctil (movimientos pequeños) se deja como lo trae pdf.js.
 */
function gentleWheelZoom(target: ViewerWindow, app: ViewerApp): void {
  target.addEventListener(
    "wheel",
    (event) => {
      if (!(event.ctrlKey || event.metaKey)) return
      const wheel = event.deltaMode !== 0 || Math.abs(event.deltaY) >= 40
      if (!wheel) return
      event.preventDefault()
      event.stopImmediatePropagation()
      const unit = event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 800 : 1
      app.updateZoom(null, Math.exp((-event.deltaY * unit) / 1000), [event.clientX, event.clientY])
    },
    { capture: true, passive: false },
  )
}

/** Con el esquema a la vista, marca solo el apartado de la página que se está leyendo, sin pulsar «Encontrar elemento actual». */
function followOutline(target: ViewerWindow, app: ViewerApp): () => void {
  const current = target.document.getElementById("viewsManagerCurrentOutlineButton") as HTMLButtonElement | null
  const follow = (): void => {
    if (app.viewsManager?.active === OUTLINE_VIEW && current && !current.disabled) app.eventBus.dispatch("currentoutlineitem", { source: app })
  }
  app.eventBus.on("pagechanging", follow)
  app.eventBus.on("pagesloaded", follow)
  return follow
}

/** El botón de vistas de la barra lateral alterna entre «Páginas» y «Esquema» en vez de abrir un menú. */
function swapViewsOnClick(target: ViewerWindow, app: ViewerApp, follow: () => void): void {
  const button = target.document.getElementById("viewsManagerSelectorButton")
  if (!button) return
  button.title = "Cambiar entre Páginas y Esquema del documento"
  button.addEventListener(
    "click",
    (event) => {
      event.preventDefault()
      event.stopImmediatePropagation()
      const views = app.viewsManager
      if (!views) return
      views.switchView(views.active === PAGES_VIEW ? OUTLINE_VIEW : PAGES_VIEW)
      follow()
    },
    true,
  )
}

type ViewerWindow = Window & { PDFViewerApplication?: ViewerApp; PDFViewerApplicationOptions?: { set: (name: string, value: unknown) => void } }

type Painting = { fields: Pick<ReviewField, "id" | "label">[]; spots: Map<string, FieldSpot>; commented: ReadonlySet<string>; onOpenField: (id: string) => void }

async function pageText(doc: PdfDocument, number: number): Promise<PdfTextItem[]> {
  const page = await doc.getPage(number)
  const viewport = page.getViewport({ scale: 1 })
  const content = await page.getTextContent()
  return content.items.flatMap((item) => {
    if (typeof item.str !== "string" || item.str.trim() === "") return []
    const [, baseline] = viewport.convertToViewportPoint(item.transform?.[4] ?? 0, item.transform?.[5] ?? 0)
    return [{ text: item.str, y: Math.max(0, ((baseline ?? 0) - (item.height ?? 0)) / viewport.height) }]
  })
}

const pageTexts = (doc: PdfDocument): Promise<PdfTextItem[][]> => Promise.all(Array.from({ length: doc.numPages }, (_, index) => pageText(doc, index + 1)))

const refuseFile = (event: Event): void => {
  event.preventDefault()
  event.stopPropagation()
}

/** Ctrl+S del visor descarga el PDF: sin el botón, tampoco por el atajo. */
const refuseSave = (event: KeyboardEvent): void => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") refuseFile(event)
}

const absoluteSources = (source: string, base: string): string => source.replace(/url\(\s*(["']?)(.*?)\1\s*\)/g, (_match, _quote, address: string) => `url("${new URL(address, base).href}")`)

const isDamaged = (reason: unknown): boolean => (reason as { name?: unknown } | null)?.name === "InvalidPDFException"

function shareAppFont(target: ViewerWindow): void {
  const family = getComputedStyle(document.body).fontFamily
  const first = family.split(",")[0]?.trim().replace(/^["']|["']$/g, "")
  if (!first) return
  for (const sheet of document.styleSheets) {
    let rules: CSSRuleList
    try {
      rules = sheet.cssRules
    } catch {
      continue
    }
    for (const rule of rules) {
      if (!(rule instanceof CSSFontFaceRule) || rule.style.getPropertyValue("font-family").replace(/["']/g, "").trim() !== first) continue
      const face = new (target as unknown as { FontFace: typeof FontFace }).FontFace(first, absoluteSources(rule.style.getPropertyValue("src"), sheet.href ?? document.baseURI), {
        weight: rule.style.getPropertyValue("font-weight") || undefined,
        style: rule.style.getPropertyValue("font-style") || undefined,
        unicodeRange: rule.style.getPropertyValue("unicode-range") || undefined,
      })
      target.document.fonts.add(face)
    }
  }
  target.document.documentElement.style.setProperty("--review-font", family)
}

const token = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

function paintPage(view: PageView, painting: Painting, icons: { plus: string; text: string }): void {
  const page = view.div
  page.querySelector(`:scope > .${ICON_LAYER}`)?.remove()
  const layer = page.ownerDocument.createElement("div")
  layer.className = ICON_LAYER
  const columns = stackedSpots(painting.spots)
  for (const field of painting.fields) {
    const spot = painting.spots.get(field.id)
    if (spot?.page !== view.id) continue
    const done = painting.commented.has(field.id)
    const label = done ? `Comentario en «${field.label}»` : `Comentar «${field.label}»`
    const button = page.ownerDocument.createElement("button")
    button.type = "button"
    button.dataset.tooltip = label
    button.setAttribute("aria-label", label)
    button.dataset.reviewField = field.id
    if (done) button.dataset.commented = "true"
    button.style.top = `${spot.y * 100}%`
    button.style.right = `${8 + (columns.get(field.id) ?? 0) * 32}px`
    button.innerHTML = done ? icons.text : icons.plus
    button.addEventListener("click", () => painting.onOpenField(field.id))
    layer.append(button)
  }
  page.append(layer)
}

const NO_FIELDS: Pick<ReviewField, "id" | "label" | "texts">[] = []

const NONE_COMMENTED: ReadonlySet<string> = new Set()

const ignore = (): void => undefined

type PdfJsViewerProps = {
  pdf: Blob
  title: string
  loading: ReactNode
  fileName?: string
  className?: string
  fields?: Pick<ReviewField, "id" | "label" | "texts">[]
  commented?: ReadonlySet<string>
  onOpenField?: (id: string) => void
}

export function PdfJsViewer({ pdf, title, loading, fileName = title, className = "h-[calc(100dvh-8rem)] min-h-120 rounded-lg border", fields = NO_FIELDS, commented = NONE_COMMENTED, onOpenField = ignore }: PdfJsViewerProps) {
  const frame = useRef<HTMLIFrameElement>(null)
  const plus = useRef<HTMLSpanElement>(null)
  const text = useRef<HTMLSpanElement>(null)
  const [viewer, setViewer] = useState<ViewerApp | null>(null)
  const [failed, setFailed] = useState<"file" | "viewer" | null>(null)
  const [spots, setSpots] = useState<Map<string, FieldSpot>>(() => new Map())
  const painting = useRef<Painting>({ fields, spots, commented, onOpenField })

  useEffect(() => {
    painting.current = { fields, spots, commented, onOpenField }
  })

  const icons = (): { plus: string; text: string } => ({ plus: plus.current?.innerHTML ?? "", text: text.current?.innerHTML ?? "" })

  useLayoutEffect(() => {
    const configure = (event: Event): void => {
      const source = (event as CustomEvent<{ source?: ViewerWindow }>).detail?.source
      if (!source || source !== frame.current?.contentWindow) return
      const options = source.PDFViewerApplicationOptions
      options?.set("defaultUrl", "")
      options?.set("disablePreferences", true)
      options?.set("disableHistory", true)
      options?.set("enableScripting", false)
      options?.set("maxImageSize", 100_000_000)
      options?.set("supportsPrinting", false)
      options?.set("enableWebGPU", false)
      options?.set("annotationEditorMode", EDITORS_OFF)
      options?.set("sidebarViewOnLoad", NO_SIDEBAR)
      options?.set("localeProperties", { lang: "es-ES" })
      options?.set("viewerCssTheme", document.documentElement.classList.contains("dark") ? 2 : 1)
    }
    document.addEventListener("webviewerloaded", configure)
    return () => document.removeEventListener("webviewerloaded", configure)
  }, [])

  const start = async (): Promise<void> => {
    try {
      const target = frame.current?.contentWindow as ViewerWindow | null | undefined
      const app = target?.PDFViewerApplication
      if (!target || !app) throw new Error("Sin visor")
      await app.initializedPromise
      const styles = target.document.createElement("link")
      styles.rel = "stylesheet"
      styles.href = VIEWER_STYLES
      target.document.head.append(styles)
      for (const [name, value] of [["--review-blue", "--brand-blue"], ["--review-warning", "--warning"], ["--review-warning-foreground", "--warning-foreground"], ["--review-tooltip-background", "--foreground"], ["--review-tooltip-foreground", "--background"]] as const) {
        target.document.documentElement.style.setProperty(name, token(value))
      }
      swapViewsOnClick(target, app, followOutline(target, app))
      gentleWheelZoom(target, app)
      app.eventBus.on("pagerendered", ({ source }) => paintPage(source, painting.current, icons()))
      shareAppFont(target)
      for (const kind of ["dragover", "drop"]) target.document.addEventListener(kind, refuseFile, true)
      target.document.addEventListener("keydown", refuseSave, true)
      await app.open({ data: new Uint8Array(await pdf.arrayBuffer()), filename: `${fileName}.pdf` })
      target.document.querySelector<HTMLInputElement>("input#fileInput")?.setAttribute("disabled", "")
      setViewer(app)
    } catch (reason) {
      setFailed(isDamaged(reason) ? "file" : "viewer")
    }
  }

  useEffect(() => {
    const doc = viewer?.pdfDocument
    if (!doc || fields.length === 0) return
    let cancelled = false
    void pageTexts(doc)
      .then((pages) => {
        if (!cancelled) setSpots(placeFields(pages, fields))
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [viewer, fields])

  useEffect(() => {
    if (!viewer) return
    const current = { fields, spots, commented, onOpenField }
    for (let index = 0; index < viewer.pdfViewer.pagesCount; index++) {
      const view = viewer.pdfViewer.getPageView(index)
      if (view) paintPage(view, current, icons())
    }
  }, [viewer, spots, commented, fields, onOpenField])

  if (failed === "file") {
    return (
      <div className="mx-auto w-full max-w-xl p-6">
        <FeedbackAlert message={DAMAGED} />
      </div>
    )
  }
  if (failed) return <NativePdf pdf={pdf} title={title} />

  return (
    <div className="relative">
      <span ref={plus} hidden>
        <MessageSquarePlus aria-hidden="true" />
      </span>
      <span ref={text} hidden>
        <MessageSquareText aria-hidden="true" />
      </span>
      {viewer ? null : <div className="absolute inset-0 z-1">{loading}</div>}
      <iframe
        ref={frame}
        src={VIEWER}
        title={title}
        data-pdf-viewer=""
        className={`${className} w-full bg-card ${viewer ? "" : "opacity-0"}`}
        onLoad={() => void start()}
      />
    </div>
  )
}
