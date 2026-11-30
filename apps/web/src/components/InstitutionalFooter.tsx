"use client"

export function InstitutionalFooter() {
  return (
    <div className="flex flex-col items-center gap-0.5 px-2 pt-2 text-center text-xs text-sidebar-foreground/80 group-data-[collapsible=icon]:hidden">
      <p className="font-heading text-sm text-sidebar-foreground italic">La Universidad que Queremos</p>
      <p suppressHydrationWarning>Copyright © {new Date().getFullYear()}</p>
      <p>Dirección de TIC&apos;s | UEB</p>
    </div>
  )
}
