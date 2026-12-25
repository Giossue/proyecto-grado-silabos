const KEY = "silabos:carrera-desde-facultad"

type Origin = { faculty: string; reopen: boolean }

const read = (): Origin | null => {
  if (typeof window === "undefined") return null
  try {
    return JSON.parse(window.sessionStorage.getItem(KEY) ?? "null") as Origin | null
  } catch {
    return null
  }
}

const write = (origin: Origin): void => window.sessionStorage.setItem(KEY, JSON.stringify(origin))

export const rememberCareerOrigin = (faculty: string): void => write({ faculty, reopen: false })

export const forgetCareerOrigin = (): void => window.sessionStorage.removeItem(KEY)

export const cameFromFaculty = (): boolean => read() !== null

export const reopenOnReturn = (): void => {
  const origin = read()
  if (origin) write({ ...origin, reopen: true })
}

export const facultyWindowToOpen = (): string | null => {
  if (typeof window === "undefined") return null
  const origin = read()
  if (origin?.reopen) return origin.faculty
  return (window.history.state as { facultyWindow?: string | null } | null)?.facultyWindow ?? null
}

export const saveFacultyWindow = (faculty: string | null): void => {
  const origin = read()
  if (origin?.reopen) write({ ...origin, reopen: false })
  window.history.replaceState({ ...window.history.state, facultyWindow: faculty }, "")
}
