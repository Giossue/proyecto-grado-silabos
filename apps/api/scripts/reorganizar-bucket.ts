import "../src/config/load-env"
import { PrismaService } from "../src/prisma/prisma.service"
import { planBucketReorganization, type ExportRow, type StoredFileRow, type SupportDocumentRow } from "../src/server/storage/bucketReorganization"
import { s3Bucket, s3Client } from "../src/server/storage/objectBucket"
import { s3Settings } from "../src/server/storage/storageConfig"

async function main(prisma: PrismaService): Promise<void> {
  const apply = process.argv.includes("--aplicar")
  const settings = s3Settings()
  const bucket = s3Bucket(s3Client(settings), settings.bucket)
  const files = await prisma.$queryRaw<StoredFileRow[]>`select archivo_id::text as id, disco as disk, ruta_archivo as path from archivos`
  const documents = await prisma.$queryRaw<(Omit<SupportDocumentRow, "fileIds"> & { fileIds: (string | null)[] })[]>`
    select tipo.nombre_tipo as title, coalesce(facultad.nombre_facultad, '') as faculty, carrera.nombre_carrera as career,
      array[documento.archivo_id::text, documento.indice_archivo_id::text] as "fileIds"
    from documentos_apoyo documento
      inner join tipos_documento_apoyo tipo on tipo.tipo_documento_apoyo_id = documento.tipo_documento_apoyo_id
      left join carreras carrera on carrera.carrera_id = documento.carrera_id
      left join facultades facultad on facultad.facultad_id = carrera.facultad_id
    order by documento.subido_en, documento.documento_apoyo_id`
  const exports = await prisma.$queryRaw<{ fileId: string; revisionNumber: number; context: unknown }[]>`
    select exportacion.archivo_pdf_id::text as "fileId", revision.numero_revision as "revisionNumber",
      coalesce(revision.contenido_enviado::jsonb -> 'academic_context', silabo.datos_academicos_silabo) as context
    from exportaciones_silabo exportacion
      inner join revisiones_silabo revision on revision.revision_silabo_id = exportacion.revision_silabo_id
      inner join silabos silabo on silabo.silabo_id = revision.silabo_id
    where exportacion.archivo_pdf_id is not null`
  const plan = planBucketReorganization({
    files,
    supportDocuments: documents.map((document) => ({ ...document, fileIds: document.fileIds.filter((id): id is string => id !== null) })),
    exports: exports.map((row): ExportRow => ({ ...row, revisionNumber: Number(row.revisionNumber), fallback: { period: "", faculty: "", career: "", subject: "", parallel: "" } })),
    bucketKeys: await bucket.list(""),
  })
  for (const move of plan.moves) console.info(JSON.stringify({ message: "mover", ...move }))
  for (const key of plan.removedKeys) console.info(JSON.stringify({ message: "borrar", key }))
  if (!apply) {
    console.info(JSON.stringify({ message: "ensayo", mover: plan.moves.length, borrar: plan.removedKeys.length, aplicar: "--aplicar" }))
    return
  }
  for (const move of plan.moves) {
    const body = await bucket.get(move.from)
    if (body === null) {
      if ((await bucket.head(move.to)) === null) throw new Error(`No existe ${move.from} ni ${move.to}.`)
    } else {
      const occupied = await bucket.get(move.to)
      if (occupied !== null && !Buffer.from(occupied).equals(Buffer.from(body))) throw new Error(`Ya existe otro archivo en ${move.to}.`)
      if (occupied === null) await bucket.put(move.to, body)
    }
    await prisma.$transaction([
      prisma.$executeRaw`select set_config('app.reinicio_institucional', 'on', true)`,
      prisma.$executeRaw`update archivos set ruta_archivo = ${move.to} where archivo_id = ${move.id}::uuid`,
    ])
    if (body !== null) await bucket.delete([move.from])
  }
  const inUse = new Set((await prisma.$queryRaw<{ path: string }[]>`select ruta_archivo as path from archivos`).map((row) => row.path))
  const removable = plan.removedKeys.filter((key) => !inUse.has(key))
  if (removable.length > 0) await bucket.delete(removable)
  console.info(JSON.stringify({ message: "listo", movidos: plan.moves.length, borrados: removable.length }))
}

const prisma = new PrismaService()
main(prisma)
  .catch((error: unknown) => {
    console.error(JSON.stringify({ message: "fallo", error: error instanceof Error ? error.message : String(error) }))
    process.exitCode = 1
  })
  .finally(() => void prisma.$disconnect())
