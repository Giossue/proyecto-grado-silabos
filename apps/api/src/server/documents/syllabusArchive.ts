import JSZip from "jszip"
import { syllabusArchiveSchema } from "@silabos/shared/schemas/syllabus"
import type { AppSession } from "../auth/types"
import { requestInput } from "../http/input"
import { forbidden, jsonError, validationError } from "../http/responses"
import { validateSchema } from "../http/schemaValidation"
import { institutionTimezone } from "../shared/clock"
import { mayView, type SyllabusFacts } from "../syllabus/policy"

export type ArchivedSyllabus = SyllabusFacts & { subject: string; parallel: string; career: string; period: string; path: string | null }

export type SyllabusArchiveDeps = {
  syllabi(ids: string[], userId: string): Promise<ArchivedSyllabus[]>
  read(path: string): Promise<Buffer>
}

export const SYLLABUS_ARCHIVE_THROTTLE = { name: "silabos-zip", maxAttempts: 10, decaySeconds: 60 }
export const OMITTED_HEADER = "X-Omitted-Syllabi"
const NOT_READY = "El PDF de estos sílabos todavía no está listo. Inténtelo de nuevo en unos minutos."
const READS_AT_ONCE = 8

const fileName = (value: string): string =>
  value
    .replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/(?<![. ])[. ]+$/, "") || "Sin nombre"

export function archiveNames(syllabi: Pick<ArchivedSyllabus, "subject" | "parallel" | "career" | "period">[]): string[] {
  const severalPeriods = new Set(syllabi.map((item) => item.period)).size > 1
  const severalCareers = new Set(syllabi.map((item) => item.career)).size > 1
  const used = new Set<string>()
  return syllabi.map((item) => {
    const folders = [...(severalPeriods ? [item.period] : []), ...(severalCareers ? [item.career] : [])]
    const base = [...folders, `${item.subject} - Paralelo ${item.parallel}`].map(fileName).join("/")
    let name = `${base}.pdf`
    for (let copy = 2; used.has(name.toLowerCase()); copy++) name = `${base} (${copy}).pdf`
    used.add(name.toLowerCase())
    return name
  })
}

function institutionClock(now: Date): Date {
  const wall = new Intl.DateTimeFormat("sv-SE", { timeZone: institutionTimezone(), dateStyle: "short", timeStyle: "medium" }).format(now)
  return new Date(`${wall.replace(" ", "T")}Z`)
}

async function storedPdfs(syllabi: ArchivedSyllabus[], read: SyllabusArchiveDeps["read"]): Promise<{ syllabus: ArchivedSyllabus; pdf: Buffer }[]> {
  const found: { syllabus: ArchivedSyllabus; pdf: Buffer }[] = []
  for (let start = 0; start < syllabi.length; start += READS_AT_ONCE) {
    const batch = await Promise.all(
      syllabi.slice(start, start + READS_AT_ONCE).map(async (syllabus) => {
        if (syllabus.state !== "aprobado" || syllabus.path === null) return []
        try {
          return [{ syllabus, pdf: await read(syllabus.path) }]
        } catch (error) {
          console.warn("No se pudo leer el PDF de un sílabo aprobado.", { error: error instanceof Error ? error.message : String(error) })
          return []
        }
      }),
    )
    found.push(...batch.flat())
  }
  return found
}

export async function syllabusArchiveFor(request: Request, session: AppSession, deps: SyllabusArchiveDeps): Promise<Response> {
  const input = await requestInput(request)
  const { errors } = await validateSchema(syllabusArchiveSchema, input)
  if (errors !== null) return validationError(errors)
  const ids = Object.values(input.syllabi as Record<string, string>).map((id) => id.toLowerCase())
  const syllabi = await deps.syllabi(ids, session.user.id)
  if (syllabi.length < ids.length || !syllabi.every((syllabus) => mayView(session, syllabus))) return forbidden()
  const ready = await storedPdfs(syllabi, deps.read)
  if (ready.length === 0) return jsonError(409, NOT_READY)
  const names = archiveNames(ready.map(({ syllabus }) => syllabus))
  const zip = new JSZip()
  const date = institutionClock(new Date())
  ready.forEach(({ pdf }, index) => zip.file(names[index], pdf, { createFolders: false, date }))
  const bytes = await zip.generateAsync({ type: "uint8array", compression: "STORE" })
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Cache-Control": "no-cache, private",
      "Content-Type": "application/zip",
      "Content-Length": String(bytes.length),
      "Content-Disposition": "attachment; filename=silabos-aprobados.zip",
      "X-Content-Type-Options": "nosniff",
      [OMITTED_HEADER]: String(ids.length - ready.length),
    },
  })
}
