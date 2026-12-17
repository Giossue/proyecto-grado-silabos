import { createElement, useEffect, useState, type ComponentProps } from "react"

type Canvas = typeof import("@/components/domain/academic/curriculum/CurriculumCanvas").CurriculumCanvas

let loaded: Canvas | null = null

export function useCurriculumCanvasReady(wanted: boolean): boolean {
  const [ready, setReady] = useState(() => loaded !== null)

  useEffect(() => {
    if (!wanted || ready) return
    let active = true
    void import("@/components/domain/academic/curriculum/CurriculumCanvas").then((module) => {
      loaded = module.CurriculumCanvas
      if (active) setReady(true)
    })

    return () => {
      active = false
    }
  }, [wanted, ready])

  return ready
}

export function LoadedCurriculumCanvas(props: ComponentProps<Canvas>) {
  return loaded ? createElement(loaded, props) : null
}
