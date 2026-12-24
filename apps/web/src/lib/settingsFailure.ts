import { ApiError } from "@/api/client"

export type SettingsFailure = { fields: Record<string, string>; message: string | null }

export const NO_FAILURE: SettingsFailure = { fields: {}, message: null }

export const settingsFailure = (reason: unknown): SettingsFailure => {
  if (!(reason instanceof ApiError)) return { fields: {}, message: "No se pudieron guardar los ajustes" }
  const fields = Object.fromEntries(Object.entries(reason.errors).map(([key, values]) => [key, values[0] ?? reason.message]))

  return { fields, message: Object.keys(fields).length === 0 ? reason.message : null }
}
