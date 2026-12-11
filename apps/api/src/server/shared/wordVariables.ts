import type { Db } from "../../prisma/db"
import { docxFields } from "../configuration/templateDocx"
import { storageWriter, type StorageWriter } from "../http/storageWriter"

const SYSTEM = "sistema"
let read: { id: string; keys: ReadonlySet<string> } | null = null

export async function wordVariablesOn(db: Db, storage: () => Pick<StorageWriter, "exists" | "get"> = storageWriter): Promise<ReadonlySet<string>> {
  const [document] = await db.$queryRaw<{ id: string; disk: string; path: string }[]>`
    select archivos.archivo_id::text as id, archivos.disco as disk, archivos.ruta_archivo as path
    from plantilla_silabo join archivos on archivos.archivo_id = plantilla_silabo.documento_archivo_id limit 1`
  if (document === undefined) return new Set()
  if (read?.id === document.id) return read.keys
  if (!(await storage().exists(document.disk, document.path))) return new Set()
  const fields = await docxFields(await storage().get(document.disk, document.path))
  const keys = new Set(fields.filter((field) => field.origen === SYSTEM).map((field) => field.clave))
  read = { id: document.id, keys }
  return keys
}
