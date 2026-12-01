import type { RoleAssignmentRecord } from "./types"

export const ROLE_COORDINATOR = "coordinador"

// Un coordinador sin carrera asignada no cuenta como rol vigente.
export function isEligible(assignment: RoleAssignmentRecord): boolean {
  return assignment.role !== ROLE_COORDINATOR || assignment.careerId !== null
}

export function eligibleAssignments(effective: RoleAssignmentRecord[]): RoleAssignmentRecord[] {
  return effective.filter(isEligible)
}

export type ActiveRoleResolution = {
  assignment: RoleAssignmentRecord | null
  writesSession: boolean
}

// Elige el rol con el que trabaja la sesión: el que eligió en /rol o, si solo tiene uno, ese.
export function resolveActiveRole(sessionRoleId: unknown, eligible: RoleAssignmentRecord[]): ActiveRoleResolution {
  const sole = eligible.length === 1 ? eligible[0] : null
  if (typeof sessionRoleId !== "string") {
    return { assignment: sole, writesSession: sole !== null }
  }
  const current = eligible.find((assignment) => assignment.id === sessionRoleId)
  if (current) return { assignment: current, writesSession: false }
  return { assignment: sole, writesSession: true }
}
