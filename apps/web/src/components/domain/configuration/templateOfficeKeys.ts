type Key = { keyCode: number; ctrlKey?: boolean; shiftKey?: boolean; altKey?: boolean }
type Change = { id: number; removed?: Key[]; added?: Key[] }

const ctrl = (letter: string): Key => ({ keyCode: letter.charCodeAt(0), ctrlKey: true })
const ctrlAlt = (letter: string): Key => ({ ...ctrl(letter), altKey: true })
const EQUALS = 187
const COMMA = 188
const PERIOD = 190
const ANGLE = 226

const NOT_USED: Record<string, Change> = {
  CopyFormat: { id: 59, removed: [ctrlAlt("C")] },
  PasteFormat: { id: 60, removed: [ctrlAlt("V")] },
  InsertEndnoteNow: { id: 120, removed: [ctrlAlt("D")] },
  InsertFootnoteNow: { id: 121, removed: [ctrlAlt("F")] },
  InsertEquation: { id: 133, removed: [{ keyCode: EQUALS, altKey: true }] },
}
const SPANISH_WORD: Record<string, Change> = {
  Save: { id: 7, added: [ctrl("G")] },
  InsertHyperlink: { id: 65, added: [ctrlAlt("K")] },
  EditSelectAll: { id: 67, added: [ctrl("E")] },
  Italic: { id: 83, added: [ctrl("K")] },
  Underline: { id: 84, added: [ctrl("S")] },
  IncreaseFontSize: {
    id: 93,
    added: [
      { keyCode: ANGLE, ctrlKey: true, shiftKey: true },
      { keyCode: PERIOD, ctrlKey: true, shiftKey: true },
    ],
  },
  DecreaseFontSize: {
    id: 94,
    added: [
      { keyCode: ANGLE, ctrlKey: true },
      { keyCode: COMMA, ctrlKey: true, shiftKey: true },
    ],
  },
  RightPara: { id: 97, added: [ctrl("D")] },
  LeftPara: { id: 98, removed: [ctrl("L")], added: [ctrl("Q")] },
}
const HIDDEN_PANELS = ["de-compact-toolbar", "de-hidden-status", "de-hidden-leftmenu", "de-hidden-rightmenu"]

const written = (type: string, keys: Key[] = [], isHidden: boolean) => keys.map((key) => ({ type, ctrlKey: false, shiftKey: false, altKey: false, commandKey: false, isLocked: false, isHidden, ...key }))

export const OFFICE_KEYS = Object.fromEntries(Object.entries({ ...NOT_USED, ...SPANISH_WORD }).map(([type, { id, removed, added }]) => [id, [...written(type, removed, true), ...written(type, added, false)]]))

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

const HISTORY_BUTTONS = "#slot-btn-undo, #slot-btn-redo"
const SAVE_BUTTONS = "#slot-btn-save, #fm-btn-save"

export type SheetIntent = "save" | "history" | null

const isHistoryKey = ({ ctrlKey, metaKey, altKey, key }: KeyboardEvent): boolean => ((ctrlKey || metaKey) && ["z", "y"].includes(key.toLowerCase())) || (altKey && key === "Backspace")

const isSaveKey = ({ ctrlKey, metaKey, altKey, key }: KeyboardEvent): boolean => (ctrlKey || metaKey) && !altKey && key.toLowerCase() === "g"

/** Dice, en cada tecla o clic dentro del editor, si fue para guardar, para deshacer o rehacer, o para otra cosa. */
export const watchIntent = (page: Document, said: (intent: SheetIntent) => void): void => {
  page.addEventListener("keydown", (event) => said(isSaveKey(event) ? "save" : isHistoryKey(event) ? "history" : null), true)
  page.addEventListener(
    "mousedown",
    ({ target }) => {
      const on = (buttons: string): boolean => target instanceof page.defaultView!.Element && target.closest(buttons) !== null
      said(on(SAVE_BUTTONS) ? "save" : on(HISTORY_BUTTONS) ? "history" : null)
    },
    true,
  )
}
