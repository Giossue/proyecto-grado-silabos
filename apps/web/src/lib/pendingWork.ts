/** Guarda lo pendiente y dice si quedó todo guardado. */
type SettleWork = () => Promise<boolean>

let settle: SettleWork | null = null

/** La pantalla que tiene algo por guardar lo anota aquí, para que cambiar de rol o cerrar sesión lo guarde antes. */
export const registerPendingWork = (work: SettleWork): (() => void) => {
  settle = work
  return () => {
    if (settle === work) settle = null
  }
}

export const settlePendingWork = async (): Promise<boolean> => {
  try {
    return settle === null || (await settle())
  } catch {
    return false
  }
}
