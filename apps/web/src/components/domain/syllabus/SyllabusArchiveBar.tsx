"use client"

import { Download } from "lucide-react"
import { useState } from "react"
import { ApiError } from "@/api/client"
import { downloadSyllabusArchive } from "@/api/documents"
import type { ApprovedSyllabi } from "@/api/syllabi"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import type { Selection } from "@/composables/useSelection"
import { saveFile } from "@/lib/saveFile"
import { toast } from "@/lib/toast"
import { SYLLABUS_ARCHIVE_LIMIT } from "@silabos/shared/schemas/syllabus"

export const NO_APPROVED: ApprovedSyllabi = { total: 0, ids: [] }

const TOO_MANY = `Se pueden descargar hasta ${SYLLABUS_ARCHIVE_LIMIT} sílabos a la vez. Use los filtros o marque los que necesita`

const failureOf = (reason: unknown): string => {
  if (!(reason instanceof ApiError)) return "No se pudo descargar el ZIP"
  if (reason.status === 429) return "Ya hizo varias descargas seguidas. Espere un minuto e inténtelo de nuevo"
  if (reason.status === 403) return "Alguno de estos sílabos ya no está a su alcance. Recargue la lista"
  return reason.message
}

const doneText = (count: number): string => (count === 1 ? "Se descargó 1 sílabo" : `Se descargaron ${count} sílabos`)

export function SyllabusArchiveBar({ selection, approved }: { selection: Selection; approved: ApprovedSyllabi }) {
  const [downloading, setDownloading] = useState(false)
  if (!selection.active) return null

  const chosen = selection.ids.size
  const count = chosen === 0 ? approved.total : chosen

  const download = async (): Promise<void> => {
    if (count > SYLLABUS_ARCHIVE_LIMIT) {
      toast.error(TOO_MANY)
      return
    }
    setDownloading(true)
    try {
      const { file, omitted } = await downloadSyllabusArchive(chosen === 0 ? approved.ids : [...selection.ids])
      saveFile(file, "Sílabos aprobados.zip")
      if (omitted === 0) toast.success(doneText(count))
      else toast.warning(`${doneText(count - omitted)}. ${omitted === 1 ? "1 no tiene" : `${omitted} no tienen`} el PDF listo todavía`)
      selection.setActive(false)
    } catch (reason) {
      toast.error(failureOf(reason))
    } finally {
      setDownloading(false)
    }
  }

  return (
    <Card className="flex-row flex-wrap items-center gap-2 px-3 py-2" role="region" aria-label="Descarga de sílabos aprobados">
      <span className="text-sm font-medium">
        {chosen === 0 ? "Marque los sílabos aprobados que necesita o descárguelos todos" : chosen === 1 ? "1 sílabo seleccionado" : `${chosen} sílabos seleccionados`}
      </span>
      {count === 0 ? null : (
        <Button type="button" size="sm" disabled={downloading} onClick={() => void download()}>
          {downloading ? <Spinner data-icon="inline-start" /> : <Download data-icon="inline-start" aria-hidden="true" />}
          {chosen === 0 ? `Descargar todos (${count})` : `Descargar (${count})`}
        </Button>
      )}
    </Card>
  )
}
