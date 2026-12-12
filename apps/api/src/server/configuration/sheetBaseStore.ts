import { isTable } from "@silabos/shared/lib/responseTable"
import type { Redis } from "ioredis"
import { isUuid } from "../academic/structure"
import { redisPrefix } from "../redis/connection"
import { isRecord } from "./phpValues"
import type { TableGrids } from "./tableAlignmentDocx"

export type SheetBase = { plantilla: string; cuadriculas: TableGrids }

export interface SheetBaseStore {
  put(sheet: string, base: SheetBase): Promise<void>
  get(sheet: string): Promise<SheetBase | null>
}

export const SHEET_BASE_SECONDS = 12 * 60 * 60

const isBase = (value: unknown): value is SheetBase => isRecord(value) && typeof value.plantilla === "string" && isRecord(value.cuadriculas) && Object.values(value.cuadriculas).every(isTable)

const problemOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

export function redisSheetBaseStore(redis: () => Redis, prefix: string = redisPrefix()): SheetBaseStore {
  const keyOf = (sheet: string) => `${prefix}plantilla:hoja:${sheet}`
  return {
    async put(sheet, base) {
      await redis().set(keyOf(sheet), JSON.stringify(base), "EX", SHEET_BASE_SECONDS)
    },
    async get(sheet) {
      const value = await redis().get(keyOf(sheet))
      if (value === null) return null
      try {
        const base: unknown = JSON.parse(value)
        return isBase(base) ? base : null
      } catch {
        return null
      }
    },
  }
}

export async function keepSheetBase(sheets: SheetBaseStore, sheet: string, base: SheetBase): Promise<void> {
  try {
    await sheets.put(sheet, base)
  } catch (error) {
    console.warn("No se pudo guardar la alineación de la hoja.", { error: problemOf(error) })
  }
}

export async function openedGrids(sheets: SheetBaseStore, sheet: unknown, templateId: string): Promise<TableGrids | null> {
  if (typeof sheet !== "string" || !isUuid(sheet)) return null
  try {
    const base = await sheets.get(sheet)
    return base?.plantilla === templateId ? base.cuadriculas : null
  } catch (error) {
    console.warn("No se pudo leer la alineación de la hoja.", { error: problemOf(error) })
    return null
  }
}
