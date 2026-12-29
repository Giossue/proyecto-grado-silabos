import { ApiError } from "@/api/client"

export const formFailures = (fallback: string): [string, unknown, string][] => [
  ["el servidor falla", new ApiError("Server Error", 500), fallback],
  ["no hay conexión", new TypeError("Failed to fetch"), fallback],
  ["lo rechazado no es un campo de la ventana", new ApiError("Datos no válidos", 422, { registro: ["El registro cambió."] }), "El registro cambió"],
]

export const shownFailure = (): string | null => document.querySelector('[data-slot="alert"][role="alert"]')?.textContent ?? null
