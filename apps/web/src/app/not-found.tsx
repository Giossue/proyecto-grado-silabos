import Image from "next/image"
import Link from "next/link"
import { paths } from "@/lib/routes"

const grid = "/grid-shape.svg"

export default function NotFound() {
  return (
    <main id="contenido" tabIndex={-1} className="relative z-1 flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-sidebar p-6 outline-hidden">
      <div aria-hidden="true" data-slot="grid-shape" className="absolute top-0 right-0 -z-1 w-full max-w-[250px] xl:max-w-[450px]">
        <Image src={grid} width={540} height={254} alt="" unoptimized />
      </div>
      <div aria-hidden="true" data-slot="grid-shape" className="absolute bottom-0 left-0 -z-1 w-full max-w-[250px] rotate-180 xl:max-w-[450px]">
        <Image src={grid} width={540} height={254} alt="" unoptimized />
      </div>
      <div className="mx-auto w-full max-w-[400px] text-center sm:max-w-[600px]">
        <div className="mb-8">
          <Image src="/logo-ueb-blanco.png" alt="Universidad Estatal de Bolívar" width={300} height={100} className="mx-auto h-auto w-full" priority />
        </div>
        <h1 className="mb-4 text-4xl font-bold text-white xl:text-7xl">
          404 <span className="sr-only">Página no encontrada</span>
        </h1>
        <p aria-hidden="true" className="mb-6 text-base text-white/70 sm:text-lg">
          Página no encontrada
        </p>
        <Link
          href={paths.dashboard}
          className="inline-flex items-center justify-center rounded-lg bg-destructive px-5 py-3.5 text-sm font-medium text-white shadow-xs hover:bg-destructive focus-ring"
        >
          Volver al inicio
        </Link>
      </div>
      <p className="absolute bottom-6 left-1/2 -translate-x-1/2 text-center text-sm text-white/50">
        Copyright &copy; {new Date().getFullYear()} Derechos Reservados Universidad Estatal de Bolívar - Carrera de Software
      </p>
    </main>
  )
}
