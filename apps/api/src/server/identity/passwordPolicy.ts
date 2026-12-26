import type { PasswordStrength } from "@silabos/shared/schemas/password"

const MIN = "El campo :attribute debe tener al menos :min caracteres."
const MINIMUM = 8

export function passwordStrength(label: string): PasswordStrength {
  return async (value) => ([...value].length < MINIMUM ? [MIN.replace(":min", String(MINIMUM)).replace(":attribute", label)] : [])
}
