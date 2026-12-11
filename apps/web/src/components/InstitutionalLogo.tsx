import Image from "next/image"

export function InstitutionalLogo() {
  return (
    <div className="flex min-w-0 items-center">
      <Image src="/logo-ueb-blanco.png" width={413} height={78} unoptimized loading="eager" fetchPriority="high" alt="Universidad Estatal de Bolívar" className="h-9 w-auto max-w-full object-contain object-left group-data-[collapsible=icon]:hidden" />
      <span className="hidden size-8 shrink-0 items-center justify-center rounded-lg bg-brand-logo-surface p-0.5 group-data-[collapsible=icon]:flex">
        <Image src="/logo-ueb-escudo.png" width={609} height={630} unoptimized alt="Universidad Estatal de Bolívar" className="h-full w-auto object-contain" />
      </span>
    </div>
  )
}
