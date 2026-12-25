import { Building2, ChevronRight, GraduationCap } from "lucide-react"
import Link from "next/link"
import { CardArrow } from "@/components/domain/CardArrow"
import { syllabiText } from "@/components/domain/syllabus/HistoryPeriods"
import { Skeleton } from "@/components/ui/skeleton"
import { cardTitleClass, clickableCardClass, highlightItemClass } from "@/lib/rowActivation"
import { cn } from "@/lib/utils"

export type HistoryCareer = { id: string; name: string; faculty: string | null; syllabi_count: number }

const GRID = "grid gap-4 md:grid-cols-2"
const cardClass = "flex h-full flex-col overflow-hidden rounded-xl bg-card text-card-foreground shadow-surface ring-1 ring-surface-ring"
const headClass = "flex items-center gap-3 border-b bg-muted px-4 py-3"

export const facultyName = (faculty: string | null): string => faculty ?? "Sin facultad"

export const careersText = (count: number): string => (count === 1 ? "1 carrera" : `${count} carreras`)

const byFaculty = (careers: HistoryCareer[]): [string, HistoryCareer[]][] => {
  const groups = new Map<string, HistoryCareer[]>()
  for (const career of careers) groups.set(facultyName(career.faculty), [...(groups.get(facultyName(career.faculty)) ?? []), career])
  return [...groups]
}

/** Una tarjeta por facultad con sus carreras dentro: la jerarquía queda a la vista y a cualquier carrera se llega en un clic. */
export function HistoryCareers({ careers, address }: { careers: HistoryCareer[]; address: (career: HistoryCareer) => string }) {
  return (
    <ul data-tour="history-careers" aria-label="Facultades" className={GRID}>
      {byFaculty(careers).map(([faculty, items]) => (
        <li key={faculty} className={cardClass}>
          <div className={headClass}>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Building2 className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="leading-snug font-semibold">{faculty}</h2>
              <p className="text-sm text-muted-foreground">
                {careersText(items.length)} · {syllabiText(items.reduce((sum, item) => sum + item.syllabi_count, 0))}
              </p>
            </div>
          </div>
          <ul aria-label={`Carreras de ${faculty}`} className="flex flex-col p-2">
            {items.map((career) => (
              <li key={career.id}>
                <Link href={address(career)} className={cn("flex items-center gap-3 rounded-md px-3 py-2.5 outline-hidden focus-ring", clickableCardClass, highlightItemClass)}>
                  <GraduationCap className="size-5 shrink-0 text-primary-readable" aria-hidden="true" />
                  <span className={cn("min-w-0 flex-1 font-medium", cardTitleClass)}>{career.name}</span>
                  <span className="shrink-0 text-sm text-muted-foreground">{syllabiText(career.syllabi_count)}</span>
                  <CardArrow />
                </Link>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}

/** El camino hasta lo que se está viendo: período, facultad y carrera. */
export function HistoryTrail({ parts }: { parts: string[] }) {
  return parts.map((part, index) => (
    <span key={part} className="inline-flex items-center gap-2">
      {index > 0 ? <ChevronRight className="size-4 shrink-0" aria-hidden="true" /> : null}
      {part}
    </span>
  ))
}

export function HistoryCareersSkeleton() {
  return (
    <div data-skeleton="history-careers" aria-hidden="true" className="flex flex-col gap-4">
      <Skeleton className="h-(--control-height) w-full sm:max-w-96" />
      <div className={GRID}>
        {[0, 1, 2, 3].map((card) => (
          <div key={card} className={cardClass}>
            <div className={headClass}>
              <Skeleton className="size-10 shrink-0 rounded-lg" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4.5 w-64 max-w-full" />
                <Skeleton className="h-3.5 w-36 max-w-full" />
              </div>
            </div>
            <div className="flex flex-col p-2">
              {[0, 1].map((row) => (
                <div key={row} className="flex h-11 items-center gap-3 px-3">
                  <Skeleton className="size-5" />
                  <Skeleton className="h-4 w-40 max-w-full" />
                  <Skeleton className="ml-auto h-3.5 w-20" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
