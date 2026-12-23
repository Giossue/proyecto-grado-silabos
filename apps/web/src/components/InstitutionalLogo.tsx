import Image from "next/image"
import whiteLogo from "../../public/logo-ueb-blanco.png"

export function InstitutionalLogo() {
  return (
    <div className="flex min-w-0 items-center">
      <Image src={whiteLogo} decoding="sync" width={413} height={78} unoptimized loading="eager" fetchPriority="high" alt="Universidad Estatal de Bolívar" className="h-9 w-auto max-w-full object-contain object-left" />
    </div>
  )
}
