import { Spinner } from "@/components/ui/spinner"

export function EditorOpening() {
  return (
    <div className="scroll-lock-offset fixed inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-background text-center text-muted-foreground" data-editor-opening>
      <Spinner className="size-10" />
      <div className="space-y-1">
        <p className="font-medium text-foreground">Abriendo el documento</p>
        <p className="text-sm">Puede tardar unos segundos</p>
      </div>
    </div>
  )
}
