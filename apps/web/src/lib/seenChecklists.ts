const KEY = "silabos:lista-vista"
const REMEMBERED = 20

const read = (): string[] => {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]")
    return Array.isArray(stored) ? stored.filter((entry): entry is string => typeof entry === "string") : []
  } catch {
    return []
  }
}

export const checklistSeen = (who: string): boolean => read().includes(who)

export const rememberChecklist = (who: string): void => {
  try {
    localStorage.setItem(KEY, JSON.stringify([...read().filter((entry) => entry !== who), who].slice(-REMEMBERED)))
  } catch {
    return
  }
}
