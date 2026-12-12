import { Prisma } from "../../generated/prisma/client"
import type { NamedOptionEntry } from "@silabos/shared/lib/optionBank"
import type { Db } from "../../prisma/db"
import type { OptionBankInput } from "./optionBank"

type EntryRow = { id: string; name: string | null; options: unknown; targets: unknown }

const textsOf = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [])

const entryOf = (row: EntryRow): NamedOptionEntry => ({ id: row.id, name: row.name, options: textsOf(row.options), targets: textsOf(row.targets) })

export async function optionBankFor(db: Db, careerId: string): Promise<NamedOptionEntry[]> {
  const rows = await db.$queryRaw<EntryRow[]>`select opcion_banco_id::text as id, nombre_opcion as name, textos_opcion as options, destinos_opcion as targets
    from opciones_banco_carrera
    where carrera_id = ${careerId}::uuid
    order by posicion_opcion asc, creado_en asc, opcion_banco_id asc`
  return rows.map(entryOf)
}

export async function optionBankCareer(db: Db, optionId: string): Promise<string | null> {
  const [row] = await db.$queryRaw<{ careerId: string }[]>`select carrera_id::text as "careerId" from opciones_banco_carrera where opcion_banco_id = ${optionId}::uuid limit 1`
  return row?.careerId ?? null
}

export async function insertOptionBankEntry(db: Db, optionId: string, careerId: string, input: OptionBankInput): Promise<NamedOptionEntry> {
  const [row] = await db.$queryRaw<EntryRow[]>`insert into opciones_banco_carrera (opcion_banco_id, carrera_id, nombre_opcion, textos_opcion, destinos_opcion, posicion_opcion)
    select ${optionId}::uuid, ${careerId}::uuid, ${input.name}, ${JSON.stringify(input.options)}::jsonb, ${JSON.stringify(input.targets)}::jsonb,
      coalesce((select max(posicion_opcion) + 1 from opciones_banco_carrera where carrera_id = ${careerId}::uuid), 0)
    returning opcion_banco_id::text as id, nombre_opcion as name, textos_opcion as options, destinos_opcion as targets`
  return entryOf(row)
}

export async function updateOptionBankRow(db: Db, optionId: string, input: OptionBankInput): Promise<NamedOptionEntry | null> {
  const [row] = await db.$queryRaw<EntryRow[]>`update opciones_banco_carrera
    set nombre_opcion = ${input.name}, textos_opcion = ${JSON.stringify(input.options)}::jsonb, destinos_opcion = ${JSON.stringify(input.targets)}::jsonb
    where opcion_banco_id = ${optionId}::uuid
    returning opcion_banco_id::text as id, nombre_opcion as name, textos_opcion as options, destinos_opcion as targets`
  return row === undefined ? null : entryOf(row)
}

export async function deleteOptionBankRow(db: Db, optionId: string): Promise<void> {
  await db.$executeRaw(Prisma.sql`delete from opciones_banco_carrera where opcion_banco_id = ${optionId}::uuid`)
}
