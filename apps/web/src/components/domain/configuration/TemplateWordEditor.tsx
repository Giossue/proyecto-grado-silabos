"use client"

import { useCallback, useEffect, useEffectEvent, useRef, useState, type RefObject } from "react"
import { useQuery } from "@tanstack/react-query"
import { openTemplateEditor } from "@/api/template"
import { keepToolbar, prepareOffice } from "@/components/domain/configuration/templateOfficeKeys"
import { OFFICE_BAR_STYLES, whenBackFits, type OfficeBack } from "@/components/domain/configuration/templateOfficeBar"
import { OFFICE_STYLES } from "@/components/domain/configuration/templateOfficeStyles"
import type { SheetInventory, SheetSelection } from "@/components/domain/configuration/sheetReview"
import type { WordField } from "@/components/domain/configuration/templateWordFields"
import { EditorOpening } from "@/components/domain/loading/EditorOpening"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { passReloadKey } from "@/composables/useReloadKey"
import type { TemplateForm } from "@silabos/shared/schemas/templateForm"

export type WordEditorHandle = { exportDocument: () => Promise<Blob | null>; documentKey: () => string | null; askInventory: () => void; goTo: (key: string) => void; redraw: (question: string) => void }

type OfficeEditor = { downloadAs: (format: string) => void; destroyEditor: () => void }
type OfficeEvent<Data> = { data: Data }
type Office = { DocEditor: new (id: string, config: Record<string, unknown>) => OfficeEditor }

declare global {
  interface Window {
    DocsAPI?: Office
  }
}

type TemplateWordEditorProps = {
  templateId: string
  fields: WordField[]
  form: TemplateForm
  disabled?: boolean
  onChange: () => void
  onSave?: () => void
  onBack?: (place: OfficeBack) => void
  onInventory?: (inventory: SheetInventory) => void
  onSelection?: (selection: SheetSelection) => void
  onPluginReady?: () => void
  handleRef?: RefObject<WordEditorHandle | null>
}

const HOLDER = "hoja-de-word"
const EXPORT_LIMIT = 60_000

const keyOf = (configuracion: Record<string, unknown> | undefined): string | null => {
  const key = (configuracion?.document as { key?: unknown } | undefined)?.key
  return typeof key === "string" && key !== "" ? key : null
}

const dress = (frame: HTMLIFrameElement): void => {
  const page = frame.contentDocument
  if (!page) return
  const style = page.createElement("style")
  style.textContent = `${OFFICE_STYLES}\n${OFFICE_BAR_STYLES}`
  page.head.append(style)
  keepToolbar(page)
  if (frame.contentWindow) passReloadKey(frame.contentWindow)
}

type OfficeThemes = { map: () => Record<string, { src?: unknown } | undefined>; setTheme: (id: string) => void; currentThemeId: () => string }

const LIGHT_THEME = "theme-ueb"
const DARK_THEME = "theme-ueb-dark"
const NEUTRAL_THEME = "theme-classic-light"
const CHOICE_KEY = "silabos-tema-editor"

const officeThemes = (frame: HTMLIFrameElement | null): OfficeThemes | null => {
  const frameWindow = frame?.contentWindow as { Common?: { UI?: { Themes?: OfficeThemes } } } | null | undefined
  return frameWindow?.Common?.UI?.Themes ?? null
}

const savedChoice = (): string | null => {
  try {
    return window.localStorage.getItem(CHOICE_KEY)
  } catch {
    return null
  }
}

let applying = false
const watched = new WeakSet<OfficeThemes>()

const rememberChoices = (themes: OfficeThemes): void => {
  if (watched.has(themes)) return
  watched.add(themes)
  const original = themes.setTheme.bind(themes)
  themes.setTheme = (id: string): void => {
    if (!applying) {
      try {
        window.localStorage.setItem(CHOICE_KEY, id)
      } catch {
        return original(id)
      }
    }
    original(id)
  }
}

const switchTheme = (themes: OfficeThemes, ids: string[]): void => {
  applying = true
  try {
    for (const id of ids) themes.setTheme(id)
  } finally {
    applying = false
  }
}

const strengthenTheme = (frame: HTMLIFrameElement | null, id: string): void => {
  const page = frame?.contentDocument
  const source = page?.getElementById(id)
  if (!page || !source?.textContent || page.getElementById(`${id}-fuerte`)) return
  const style = page.createElement("style")
  style.id = `${id}-fuerte`
  style.textContent = source.textContent.replace(":root .", ":root body.")
  page.head.append(style)
}

const dressTheme = (frame: HTMLIFrameElement | null): boolean => {
  const themes = officeThemes(frame)
  if (!themes) return false
  const known = themes.map()
  const chosen = savedChoice()
  const wanted = chosen !== null && known[chosen] !== undefined ? chosen : document.documentElement.classList.contains("dark") ? DARK_THEME : LIGHT_THEME
  const found = known[wanted]
  if (!found) return false
  rememberChoices(themes)
  if (themes.currentThemeId() !== wanted) switchTheme(themes, [wanted])
  else if (found.src) switchTheme(themes, [NEUTRAL_THEME, wanted])
  strengthenTheme(frame, wanted)
  return true
}

const keepTheme = (frame: HTMLIFrameElement | null, settled: () => void): (() => void) => {
  let tries = 0
  let told = false
  const tell = (): void => {
    if (told) return
    told = true
    settled()
  }
  const apply = (): void => {
    tries = 0
    window.clearInterval(timer)
    timer = window.setInterval(() => {
      tries += 1
      if (dressTheme(frame) || tries >= 40) {
        window.clearInterval(timer)
        tell()
      }
    }, 250)
  }
  let timer = 0
  apply()
  const watcher = new MutationObserver(apply)
  watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
  return () => {
    window.clearInterval(timer)
    watcher.disconnect()
  }
}

const loadOffice = (source: string): Promise<Office> =>
  new Promise((resolve, reject) => {
    if (window.DocsAPI) return resolve(window.DocsAPI)
    const script = document.createElement("script")
    script.src = source
    script.onload = () => (window.DocsAPI ? resolve(window.DocsAPI) : reject(new Error("ONLYOFFICE no está disponible")))
    script.onerror = () => {
      script.remove()
      reject(new Error("ONLYOFFICE no está disponible"))
    }
    document.head.append(script)
  })

export default function TemplateWordEditor({ templateId, fields, form, disabled = false, onChange, onSave, onBack, onInventory, onSelection, onPluginReady, handleRef }: TemplateWordEditorProps) {
  const place = useRef<HTMLDivElement>(null)
  const editor = useRef<OfficeEditor | null>(null)
  const plugin = useRef<Window | null>(null)
  const download = useRef<((address: string) => void) | null>(null)
  const unsaved = useRef(false)
  const settling = useRef(false)
  const [broken, setBroken] = useState(false)
  const [ready, setReady] = useState(false)
  const [openedForm] = useState(form)
  const setup = useQuery({ queryKey: ["template", "editor", templateId], queryFn: () => openTemplateEditor(templateId, openedForm), staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false, retry: false })
  const sheetKey = keyOf(setup.data?.configuracion)

  const tellPlugin = useCallback((message: Record<string, unknown>): void => plugin.current?.postMessage(message, window.location.origin), [])

  const stateChanged = useEffectEvent((changed: boolean): void => {
    unsaved.current = changed
    if (changed) return onChange()
    if (settling.current) settling.current = false
    else onSave?.()
  })

  const backPlaced = useEffectEvent((place: OfficeBack): void => onBack?.(place))

  useEffect(() => {
    const holder = place.current
    const opening = setup.data
    if (!holder || !opening) return
    let gone = false
    let opened: OfficeEditor | null = null
    let stopLooking = (): void => undefined
    let stopTheme = (): void => undefined
    loadOffice(opening.script).then(
      (office) => {
        if (gone) return
        const frame = document.createElement("div")
        frame.id = HOLDER
        holder.replaceChildren(frame)
        prepareOffice()
        opened = new office.DocEditor(HOLDER, {
          ...opening.configuracion,
          width: "100%",
          height: "100%",
          events: {
            onDocumentReady: () => {
              editor.current = opened
              stopTheme()
              stopTheme = keepTheme(holder.querySelector("iframe"), () => setReady(true))
            },
            onDocumentStateChange: ({ data }: OfficeEvent<boolean>) => stateChanged(data),
            onDownloadAs: ({ data }: OfficeEvent<{ url: string }>) => download.current?.(data.url),
            onError: () => setBroken(true),
          },
        })
        const page = holder.querySelector("iframe")
        page?.addEventListener("load", () => {
          dress(page)
          stopLooking()
          if (page.contentDocument) stopLooking = whenBackFits(page.contentDocument, (place) => backPlaced(place))
        })
      },
      () => {
        if (!gone) setBroken(true)
      },
    )
    return () => {
      gone = true
      stopLooking()
      stopTheme()
      backPlaced(null)
      editor.current = null
      plugin.current = null
      opened?.destroyEditor()
      holder.replaceChildren()
    }
  }, [setup.data])

  const sendFields = useEffectEvent((): void => tellPlugin({ campos: "lista", lista: fields }))
  const inventoryRead = useEffectEvent((inventory: SheetInventory): void => onInventory?.(inventory))
  const selectionRead = useEffectEvent((selection: SheetSelection): void => onSelection?.(selection))
  const pluginReady = useEffectEvent((): void => onPluginReady?.())
  useEffect(() => {
    const answer = (event: MessageEvent): void => {
      if (event.origin !== window.location.origin) return
      const message = event.data as { campos?: unknown; claves?: unknown; tablas?: unknown; clave?: unknown; tabla?: unknown } | null
      if (message?.campos === "pide") {
        plugin.current = event.source as Window
        sendFields()
        pluginReady()
      } else if (message?.campos === "inventario" && Array.isArray(message.claves) && Array.isArray(message.tablas)) {
        inventoryRead({ claves: message.claves as string[], tablas: message.tablas as SheetInventory["tablas"] })
      } else if (message?.campos === "seleccion" && typeof message.clave === "string") {
        selectionRead({ clave: message.clave, tabla: (message.tabla ?? null) as SheetSelection["tabla"] })
      }
    }
    window.addEventListener("message", answer)
    return () => window.removeEventListener("message", answer)
  }, [])
  useEffect(() => {
    sendFields()
  }, [fields])

  const exportDocument = useCallback(async (): Promise<Blob | null> => {
    const opened = editor.current
    if (!opened) return null
    const address = await new Promise<string>((resolve, reject) => {
      const limit = setTimeout(() => reject(new Error("El editor de Word no respondió")), EXPORT_LIMIT)
      download.current = (found) => {
        clearTimeout(limit)
        resolve(found)
      }
      opened.downloadAs("docx")
    })
    const { pathname, search } = new URL(address, window.location.href)
    const response = await fetch(`${pathname}${search}`)
    if (!response.ok) throw new Error("El editor de Word no respondió")
    const file = await response.blob()
    if (unsaved.current) {
      settling.current = true
      tellPlugin({ campos: "guardado" })
    }
    return file
  }, [tellPlugin])

  const documentKey = useCallback((): string | null => sheetKey, [sheetKey])
  const askInventory = useCallback((): void => tellPlugin({ campos: "inventario" }), [tellPlugin])
  const goTo = useCallback((key: string): void => tellPlugin({ campos: "ir", clave: key }), [tellPlugin])
  const redraw = useCallback((question: string): void => tellPlugin({ campos: "redibujar", clave: question }), [tellPlugin])

  useEffect(() => {
    if (!handleRef) return
    handleRef.current = { exportDocument, documentKey, askInventory, goTo, redraw }
    return () => {
      handleRef.current = null
    }
  }, [exportDocument, documentKey, askInventory, goTo, redraw, handleRef])

  const failed = setup.isError || broken
  useEffect(() => {
    if (failed) backPlaced("broken")
  }, [failed])

  if (failed) {
    return (
      <Alert variant="destructive">
        <AlertDescription>No se pudo abrir el editor del documento. Recargue la página</AlertDescription>
      </Alert>
    )
  }
  return (
    <div className="relative h-full" inert={disabled} data-word-editor>
      <div ref={place} className={ready ? "h-full" : "h-full opacity-0"} />
      {ready ? null : <EditorOpening />}
    </div>
  )
}
