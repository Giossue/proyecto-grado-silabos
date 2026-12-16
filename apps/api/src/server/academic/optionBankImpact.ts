import type { OptionTarget } from "@silabos/shared/lib/optionBank"
import type { Db } from "../../prisma/db"

export const OPTION_BANK_CONFIRM = "confirm_option_bank"
export const OPTION_BANK_LOSES = "Con este cambio, grupos del banco de opciones dejan de aparecer en algunos campos."

export type BankUse = { group: string; careerId: string; target: string }
export type BankImpact = { field: string; groups: number; careers: number }

/** Groups of every career that show in any of these targets. */
export async function optionBankUsesOn(db: Db, targets: readonly string[]): Promise<BankUse[]> {
  if (targets.length === 0) return []
  return db.$queryRaw<BankUse[]>`select o.opcion_banco_id::text as "group", o.carrera_id::text as "careerId", destino as target
    from opciones_banco_carrera o cross join lateral jsonb_array_elements_text(o.destinos_opcion) destino
    where o.destinos_opcion ?| ${[...targets]}::text[] and destino = any(${[...targets]}::text[])`
}

/** Targets of the current template that the new one no longer has. */
export const lostTargets = (before: readonly OptionTarget[], after: readonly OptionTarget[]): OptionTarget[] => {
  const kept = new Set(after.map((target) => target.id))
  return before.filter((target) => !kept.has(target.id))
}

export function bankImpact(lost: readonly OptionTarget[], uses: readonly BankUse[]): BankImpact[] {
  return lost.flatMap((target) => {
    const here = uses.filter((use) => use.target === target.id)
    if (here.length === 0) return []
    return [{ field: `${target.label} (${target.group})`, groups: new Set(here.map((use) => use.group)).size, careers: new Set(here.map((use) => use.careerId)).size }]
  })
}
