import type { Db } from "../../prisma/db"
import type { StoredObjectInput } from "./supportDocumentWrites"

export async function insertStoredObject(db: Db, row: StoredObjectInput): Promise<void> {
  await db.archivos.create({
    data: {
      archivo_id: row.id,
      disco: row.disk,
      ruta_archivo: row.path,
      nombre_archivo: row.name,
      tipo_archivo: row.mime,
      tamano_bytes: BigInt(row.size),
      hash_archivo: row.sha256,
      categoria: row.classification,
      subido_por: row.ownerId,
      almacenado_en: new Date(row.storedAt * 1000),
    },
  })
}
