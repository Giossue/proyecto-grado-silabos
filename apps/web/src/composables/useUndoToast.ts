import { useCallback, useEffect, useRef } from "react"
import { toast } from "@/lib/toast"

/** «Deshacer» vale mientras la pregunta sigue en pantalla: después devolvería un valor viejo sobre lo escrito. */
export function useUndoToast(): (message: string, onUndo: () => void) => void {
  const shown = useRef<(string | number)[]>([])
  useEffect(() => {
    const ids = shown.current
    return () => ids.forEach((id) => toast.dismiss(id))
  }, [])
  return useCallback((message, onUndo) => {
    shown.current.push(toast.undo(message, onUndo))
  }, [])
}
