"use client"

import { ArrowLeft, BookOpenCheck, Building2, FileText, Info, ListChecks, UsersRound } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useLayoutEffect, useRef, useSyncExternalStore } from "react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { PHONE, useMediaQuery } from "@/hooks/useMediaQuery"
import { cameFromFaculty, reopenOnReturn } from "@/lib/facultyWindow"
import { paths } from "@/lib/routes"

/** The career Administration works on: `id` for the API, `code` for page addresses. */
export type AdminCareer = { id: string; code: string }

export type AdminCareerScreen = "curriculum" | "schedule" | "teachers" | "project" | "documents" | "data"

const screens: Array<{ value: AdminCareerScreen; label: string; icon: typeof BookOpenCheck; href: (career: string) => string }> = [
  { value: "data", label: "Datos", icon: Info, href: paths.admin.careerData },
  { value: "curriculum", label: "Malla", icon: BookOpenCheck, href: paths.admin.careerCurriculum },
  { value: "schedule", label: "Materias y paralelos", icon: Building2, href: paths.admin.careerSchedule },
  { value: "teachers", label: "Docentes", icon: UsersRound, href: paths.admin.careerTeachers },
  { value: "project", label: "Banco de opciones", icon: ListChecks, href: paths.admin.careerProject },
  { value: "documents", label: "Documentos de apoyo", icon: FileText, href: paths.admin.careerDocuments },
]

const LABEL = "Trabajo de la carrera"

const neverChanges = (): (() => void) => () => undefined

export function AdminCareerBackLink() {
  const fromFaculty = useSyncExternalStore(neverChanges, cameFromFaculty, () => false)

  return (
    <Button asChild variant="link" className="h-auto px-0">
      <Link href={fromFaculty ? paths.admin.faculties : paths.admin.careers} onClick={fromFaculty ? reopenOnReturn : undefined}>
        <ArrowLeft aria-hidden="true" />
        {fromFaculty ? "Volver a facultades" : "Volver a carreras"}
      </Link>
    </Button>
  )
}

type AdminCareerSwitch = { careerCode: string; current: AdminCareerScreen }

function useCareerScreen({ careerCode, current }: AdminCareerSwitch): (value: string) => void {
  const router = useRouter()

  return (value) => {
    const screen = screens.find((item) => item.value === value)
    if (screen && screen.value !== current) router.push(screen.href(careerCode))
  }
}

function AdminCareerPicker(props: AdminCareerSwitch) {
  const go = useCareerScreen(props)

  return (
    <Select value={props.current} onValueChange={go}>
      <SelectTrigger aria-label={LABEL} className="w-full bg-card">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {screens.map(({ value, label, icon: Icon }) => (
          <SelectItem key={value} value={value}>
            <Icon aria-hidden="true" />
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function AdminCareerTabs({ careerCode, current }: AdminCareerSwitch) {
  const go = useCareerScreen({ careerCode, current })
  const scroller = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const strip = scroller.current
    const chosen = strip?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!strip || !chosen) return
    const [outer, inner] = [strip.getBoundingClientRect(), chosen.getBoundingClientRect()]
    if (inner.left >= outer.left && inner.right <= outer.right) return
    strip.scrollLeft += inner.left - outer.left - (outer.width - inner.width) / 2
  }, [current])

  return (
    <Tabs value={current} onValueChange={go}>
      <div ref={scroller} data-career-strip className="-mx-6 -my-1 overflow-x-auto overscroll-x-contain px-6 py-1 [scrollbar-width:none]">
        <TabsList className="w-max justify-start" aria-label={LABEL}>
          {screens.map(({ value, label, icon: Icon }) => (
            <TabsTrigger key={value} value={value} aria-controls={undefined} className="flex-none gap-2 px-3">
              <Icon aria-hidden="true" />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
    </Tabs>
  )
}

/** Va en `switcher` de `PageFrame`, entre «Volver» y el título: pestañas, o un desplegable en celular. */
export function AdminCareerSwitcher(props: AdminCareerSwitch) {
  return useMediaQuery(PHONE) ? <AdminCareerPicker {...props} /> : <AdminCareerTabs {...props} />
}
