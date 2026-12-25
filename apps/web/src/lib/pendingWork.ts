/** Guarda lo pendiente y dice si quedó todo guardado. */
type SettleWork = () => Promise<boolean>

let settle: SettleWork | null = null

/** Si el servidor no contesta, no se deja a la persona esperando: lo pendiente sigue en su equipo. */
const WAIT_MS = 8_000

/** La pantalla que tiene algo por guardar lo anota aquí, para que cambiar de rol o cerrar sesión lo guarde antes. */
export const registerPendingWork = (work: SettleWork): (() => void) => {
  settle = work
  return () => {
    if (settle === work) settle = null
  }
}

export const settlePendingWork = async (): Promise<boolean> => {
  if (settle === null) return true
  let timer: ReturnType<typeof setTimeout> | undefined
  const tooLong = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), WAIT_MS)
  })
  try {
    return await Promise.race([settle(), tooLong])
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}
