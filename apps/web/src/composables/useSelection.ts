import { useCallback, useState } from "react"

export type CheckState = boolean | "indeterminate"

export type Selection = {
  active: boolean
  ids: ReadonlySet<string>
  setActive: (active: boolean) => void
  mark: (ids: readonly string[], checked: boolean) => void
  toggle: (id: string) => void
  stateOf: (ids: readonly string[]) => CheckState
}

const NOTHING: ReadonlySet<string> = new Set()

export function useSelection(): Selection {
  const [active, setShown] = useState(false)
  const [ids, setIds] = useState(NOTHING)

  const setActive = useCallback((next: boolean): void => {
    setShown(next)
    setIds(NOTHING)
  }, [])
  const mark = useCallback((changed: readonly string[], checked: boolean): void => {
    setIds((current) => (checked ? new Set([...current, ...changed]) : new Set([...current].filter((id) => !changed.includes(id)))))
  }, [])
  const toggle = useCallback((id: string): void => {
    setIds((current) => (current.has(id) ? new Set([...current].filter((item) => item !== id)) : new Set([...current, id])))
  }, [])
  const stateOf = (asked: readonly string[]): CheckState => {
    const count = asked.filter((id) => ids.has(id)).length
    return count === 0 ? false : count === asked.length ? true : "indeterminate"
  }

  return { active, ids, setActive, mark, toggle, stateOf }
}
