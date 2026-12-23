import { SYLLABUS_ARCHIVE_LIMIT } from "@silabos/shared/schemas/syllabus"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"

export type ApprovedSyllabi = { total: number; ids: string[] }

export async function approvedSyllabi(db: Db, table: string, from: Prisma.Sql, where: Prisma.Sql): Promise<ApprovedSyllabi> {
  const syllabus = (column: string) => Prisma.raw(`${table}.${column}`)
  const rows = await db.$queryRaw<{ id: string; total: number }[]>(
    Prisma.sql`select ${syllabus("silabo_id")}::text as id, count(*) over()::int as total ${from}
      where ${where} and ${syllabus("estado_silabo")} = 'aprobado' order by ${syllabus("silabo_id")} limit ${SYLLABUS_ARCHIVE_LIMIT}`,
  )
  return { total: rows[0]?.total ?? 0, ids: rows.map((row) => row.id) }
}
