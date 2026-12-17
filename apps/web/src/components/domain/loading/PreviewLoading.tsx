import { Spinner } from "@/components/ui/spinner"

export function PreviewLoading() {
  return (
    <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-4 text-center text-muted-foreground" data-preview-loading>
      <Spinner className="size-10" />
      <div className="space-y-1">
        <p className="font-medium text-foreground">Preparando el documento</p>
        <p className="text-sm">Puede tardar unos segundos</p>
      </div>
    </div>
  )
}
