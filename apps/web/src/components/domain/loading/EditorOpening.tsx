import { Spinner } from "@/components/ui/spinner"

export function EditorOpening() {
  return (
    <div className="scroll-lock-offset fixed inset-0 z-40 flex items-center justify-center bg-background text-muted-foreground" data-editor-opening>
      <Spinner className="size-10" />
    </div>
  )
}
