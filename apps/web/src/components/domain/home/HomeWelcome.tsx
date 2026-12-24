import { Skeleton } from "@/components/ui/skeleton"
import { useInstitutionToday } from "@/composables/useInstitutionDate"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { useSession } from "@/state/session"

export function HomeWelcome() {
  const name = useSession().session?.user.name
  const today = useInstitutionToday()

  return (
    <section aria-label="Bienvenida" className="relative isolate overflow-hidden rounded-lg border bg-sidebar px-5 py-8 text-sidebar-foreground sm:px-8 sm:py-10">
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-navbar-border" />
      <span aria-hidden="true" className="absolute inset-y-0 right-0 -z-10 w-full max-w-lg bg-[url('/grid-shape.svg')] bg-cover bg-left opacity-60" />
      <div className="flex max-w-4xl flex-col gap-3">
        <p className="opacity-80 first-letter:uppercase">{formatDateDisplay(today, { dateStyle: "full" })}</p>
        {name === undefined ? (
          <Skeleton className="h-9 w-80 max-w-full bg-sidebar-foreground/20" />
        ) : (
          <h2 className="text-2xl font-semibold text-balance sm:text-3xl">Bienvenido, {name}</h2>
        )}
        <p className="max-w-2xl text-pretty opacity-90">Este es el nuevo sistema de sílabos de la Universidad Estatal de Bolívar, para elaborar, revisar y firmar los sílabos en línea</p>
      </div>
    </section>
  )
}
