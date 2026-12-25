import { GraduationCap } from "lucide-react"
import Link from "next/link"
import { CardArrow } from "@/components/domain/CardArrow"
import { syllabiText } from "@/components/domain/syllabus/HistoryPeriods"
import { Skeleton } from "@/components/ui/skeleton"
import { cardTitleClass, clickableCardClass, highlightItemClass } from "@/lib/rowActivation"
import { cn } from "@/lib/utils"

export type HistoryCareer = { id: string; name: string; faculty: string | null; syllabi_count: number }

const listClass = "flex flex-col rounded-xl bg-card p-2 text-card-foreground shadow-surface ring-1 ring-surface-ring"

const byFaculty = (careers: HistoryCareer[]): [string, HistoryCareer[]][] => {
  const groups = new Map<string, HistoryCareer[]>()
  for (const career of careers) groups.set(career.faculty ?? "Sin facultad", [...(groups.get(career.faculty ?? "Sin facultad") ?? []), career])
  return [...groups]
}

/** Las carreras de un período, a la vista y separadas por facultad: así se llega a cualquiera en un clic. */
export function HistoryCareers({ careers, address }: { careers: HistoryCareer[]; address: (career: HistoryCareer) => string }) {
  return (
    <div data-tour="history-careers" className="flex flex-col gap-6 pt-2">
      {byFaculty(careers).map(([faculty, items]) => (
        <section key={faculty} aria-label={faculty} className="flex flex-col gap-3">
          <h2 className="font-semibold">{faculty}</h2>
          <ul className={listClass}>
            {items.map((career) => (
              <li key={career.id}>
                <Link href={address(career)} className={cn("flex items-center gap-3 rounded-md px-3 py-2.5 outline-hidden focus-ring", clickableCardClass, highlightItemClass)}>
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary-readable">
                    <GraduationCap className="size-5" aria-hidden="true" />
                  </span>
                  <span className={cn("min-w-0 flex-1 font-medium", cardTitleClass)}>{career.name}</span>
                  <span className="shrink-0 text-muted-foreground">{syllabiText(career.syllabi_count)}</span>
                  <CardArrow />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

export function HistoryCareersSkeleton() {
  return (
    <div data-skeleton="history-careers" aria-hidden="true" className="flex flex-col gap-6">
      <Skeleton className="h-(--control-height) w-full sm:max-w-96" />
      {[0, 1].map((group) => (
        <div key={group} className="flex flex-col gap-3">
          <Skeleton className="h-5 w-72 max-w-full" />
          <div className={listClass}>
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex items-center gap-3 px-3 py-2.5">
                <Skeleton className="size-9 rounded-lg" />
                <Skeleton className="h-4 w-48 max-w-full" />
                <Skeleton className="ml-auto h-4 w-20" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
