import { Spinner } from "@/components/ui/spinner"

export function PreviewLoading() {
  return (
    <div className="flex min-h-[50dvh] items-center justify-center text-muted-foreground" data-preview-loading>
      <Spinner className="size-10" />
    </div>
  )
}
