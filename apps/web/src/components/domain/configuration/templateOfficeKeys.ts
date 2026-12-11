type Key = { keyCode: number; ctrlKey?: boolean; shiftKey?: boolean; altKey?: boolean }

const ACTIONS = { CopyFormat: 59, PasteFormat: 60, IncreaseFontSize: 93, DecreaseFontSize: 94, InsertEndnoteNow: 120, InsertFootnoteNow: 121, InsertEquation: 133 }
type Action = keyof typeof ACTIONS

const REMOVED: Partial<Record<Action, Key[]>> = {
  CopyFormat: [{ keyCode: 67, ctrlKey: true, altKey: true }],
  PasteFormat: [{ keyCode: 86, ctrlKey: true, altKey: true }],
  InsertEndnoteNow: [{ keyCode: 68, ctrlKey: true, altKey: true }],
  InsertFootnoteNow: [{ keyCode: 70, ctrlKey: true, altKey: true }],
  InsertEquation: [{ keyCode: 187, altKey: true }],
}
const FROM_WORD: Partial<Record<Action, Key[]>> = {
  IncreaseFontSize: [
    { keyCode: 226, ctrlKey: true, shiftKey: true },
    { keyCode: 190, ctrlKey: true, shiftKey: true },
  ],
  DecreaseFontSize: [
    { keyCode: 226, ctrlKey: true },
    { keyCode: 188, ctrlKey: true, shiftKey: true },
  ],
}
const HIDDEN_PANELS = ["de-compact-toolbar", "de-hidden-status", "de-hidden-leftmenu", "de-hidden-rightmenu"]

const written = (keys: Partial<Record<Action, Key[]>>, isHidden: boolean): [number, unknown[]][] =>
  Object.entries(keys).map(([type, combinations]) => [ACTIONS[type as Action], combinations.map((key) => ({ type, ctrlKey: false, shiftKey: false, altKey: false, commandKey: false, isLocked: false, isHidden, ...key }))])

export const OFFICE_KEYS = Object.fromEntries([...written(REMOVED, true), ...written(FROM_WORD, false)])

export const prepareOffice = (): void => {
  try {
    localStorage.setItem("de-shortcuts", JSON.stringify(OFFICE_KEYS))
    HIDDEN_PANELS.forEach((panel) => localStorage.removeItem(panel))
  } catch {
    return
  }
}

export const keepToolbar = (page: Document): void =>
  page.addEventListener(
    "dblclick",
    (event) => {
      if (event.target instanceof page.defaultView!.Element && event.target.closest(".ribtab")) event.stopPropagation()
    },
    true,
  )
