"use client"

export function InstitutionalFooter() {
  return (
    <div className="flex flex-col items-center gap-0.5 px-2 pt-2 text-center text-xs text-sidebar-foreground/80 group-data-[collapsible=icon]:hidden">
      <p className="px-[0.3em] py-[0.25em] font-(family-name:--ueb-font-brand) text-lg text-sidebar-foreground">La Universidad que Queremos</p>
      <p className="mt-1" suppressHydrationWarning>Copyright © {new Date().getFullYear()}</p>
      <p>Carrera de Software</p>
    </div>
  )
}
