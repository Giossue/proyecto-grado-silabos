"use client"

import { useCallback, useEffect, useEffectEvent, useRef, useState, type RefObject } from "react"
import { useQuery } from "@tanstack/react-query"
import { getTemplateEditor } from "@/api/template"
import { keepToolbar, prepareOffice } from "@/components/domain/configuration/templateOfficeKeys"
import { OFFICE_STYLES } from "@/components/domain/configuration/templateOfficeStyles"
import type { WordField } from "@/components/domain/configuration/templateWordFields"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { passReloadKey } from "@/composables/useReloadKey"

export type WordEditorHandle = { exportDocument: () => Promise<Blob | null> }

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
  disabled?: boolean
  onChange: () => void
  onSave?: () => void
  handleRef?: RefObject<WordEditorHandle | null>
}

const HOLDER = "hoja-de-word"
const EXPORT_LIMIT = 60_000

const dress = (frame: HTMLIFrameElement): void => {
  const page = frame.contentDocument
  if (!page) return
  const style = page.createElement("style")
  style.textContent = OFFICE_STYLES
  page.head.append(style)
  keepToolbar(page)
  if (frame.contentWindow) passReloadKey(frame.contentWindow)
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

export default function TemplateWordEditor({ templateId, fields, disabled = false, onChange, onSave, handleRef }: TemplateWordEditorProps) {
  const place = useRef<HTMLDivElement>(null)
  const editor = useRef<OfficeEditor | null>(null)
  const plugin = useRef<Window | null>(null)
  const download = useRef<((address: string) => void) | null>(null)
  const unsaved = useRef(false)
  const settling = useRef(false)
  const [broken, setBroken] = useState(false)
  const setup = useQuery({ queryKey: ["template", "editor", templateId], queryFn: () => getTemplateEditor(templateId), staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false, retry: false })

  const tellPlugin = useCallback((message: Record<string, unknown>): void => plugin.current?.postMessage(message, window.location.origin), [])

  const stateChanged = useEffectEvent((changed: boolean): void => {
    unsaved.current = changed
    if (changed) return onChange()
    if (settling.current) settling.current = false
    else onSave?.()
  })

  useEffect(() => {
    const holder = place.current
    const opening = setup.data
    if (!holder || !opening) return
    let gone = false
    let opened: OfficeEditor | null = null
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
            },
            onDocumentStateChange: ({ data }: OfficeEvent<boolean>) => stateChanged(data),
            onDownloadAs: ({ data }: OfficeEvent<{ url: string }>) => download.current?.(data.url),
            onError: () => setBroken(true),
          },
        })
        const page = holder.querySelector("iframe")
        page?.addEventListener("load", () => dress(page))
      },
      () => {
        if (!gone) setBroken(true)
      },
    )
    return () => {
      gone = true
      editor.current = null
      plugin.current = null
      opened?.destroyEditor()
      holder.replaceChildren()
    }
  }, [setup.data])

  const sendFields = useEffectEvent((): void => tellPlugin({ campos: "lista", lista: fields }))
  useEffect(() => {
    const answer = (event: MessageEvent): void => {
      if (event.origin !== window.location.origin || (event.data as { campos?: unknown } | null)?.campos !== "pide") return
      plugin.current = event.source as Window
      sendFields()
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

  useEffect(() => {
    if (!handleRef) return
    handleRef.current = { exportDocument }
    return () => {
      handleRef.current = null
    }
  }, [exportDocument, handleRef])

  if (setup.isError || broken) {
    return (
      <Alert variant="destructive">
        <AlertDescription>No se pudo abrir el editor del documento. Recargue la página</AlertDescription>
      </Alert>
    )
  }
  return (
    <div className="h-full" inert={disabled} data-word-editor>
      {setup.data ? null : <LoadingSkeleton variant="template" />}
      <div ref={place} className="h-full" />
    </div>
  )
}
