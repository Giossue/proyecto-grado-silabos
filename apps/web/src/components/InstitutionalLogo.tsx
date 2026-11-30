import Image from "next/image"

export function InstitutionalLogo() {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-logo-surface p-0.5">
        <Image src="/logo-ueb-escudo.png" width={609} height={630} unoptimized loading="eager" fetchPriority="high" alt="Universidad Estatal de Bolívar" className="h-full w-auto object-contain" />
      </span>
      <span className="flex min-w-0 flex-col text-left leading-tight group-data-[collapsible=icon]:hidden">
        <span className="font-heading text-base font-bold">UEB</span>
        <span className="truncate text-xs">Universidad Estatal de Bolívar</span>
      </span>
    </div>
  )
}
