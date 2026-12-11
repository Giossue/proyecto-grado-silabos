import { useEffect, useEffectEvent } from "react"

const isReloadKey = (event: KeyboardEvent): boolean => event.key === "F5" || ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "r")

export const useReloadKey = (hold: () => boolean): void => {
  const pressed = useEffectEvent((event: KeyboardEvent): void => {
    if (isReloadKey(event) && hold()) event.preventDefault()
  })

  useEffect(() => {
    const listen = (event: KeyboardEvent): void => pressed(event)
    window.addEventListener("keydown", listen, true)
    return () => window.removeEventListener("keydown", listen, true)
  }, [])
}

export const passReloadKey = (frame: Window): void =>
  frame.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "F5" && !window.dispatchEvent(new KeyboardEvent("keydown", { key: event.key, cancelable: true }))) event.preventDefault()
    },
    true,
  )
