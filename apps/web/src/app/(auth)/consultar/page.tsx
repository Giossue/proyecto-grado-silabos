"use client"

import { useQuery } from "@tanstack/react-query"
import { ArrowLeft, ArrowRight, GraduationCap, LogIn, Search } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, useState, type ReactNode } from "react"
import { getPublicCareerSubjects, getPublicFaculties, getPublicSyllabusPdf, type PublicSubject } from "@/api/publicSyllabi"
import { AppearanceToggle } from "@/components/AppearanceToggle"
import { InstitutionalLogo } from "@/components/InstitutionalLogo"
import { DocumentPdf } from "@/components/domain/DocumentPdf"
import { DownloadPdfButton } from "@/components/domain/DownloadPdfButton"
import { EmptyState } from "@/components/domain/EmptyState"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useClientFilter } from "@/composables/useClientFilter"
import { goBack } from "@/lib/goBack"
import { errorMessage } from "@/lib/queryClient"
import { paths } from "@/lib/routes"
import { mergeUrlParams } from "@/lib/urlFilters"
import { studyModalityLabel } from "@silabos/shared/schemas/academic"

const NO_SUBJECTS: PublicSubject[] = []

const PAGE = "mx-auto w-full max-w-6xl px-4 md:px-8"

const HOVER_CARD = "transition-[translate,border-color,box-shadow] duration-250 hover:-translate-y-1 hover:border-primary-readable hover:ring-2 hover:ring-primary-readable/15 motion-reduce:hover:translate-y-0"

const subjectText = (subject: PublicSubject) => [subject.subject, subject.code]

const facultyAddress = (faculty: string): string => `${paths.publicSyllabi}?facultad=${encodeURIComponent(faculty)}`

const careerAddress = (career: string): string => `${paths.publicSyllabi}?carrera=${encodeURIComponent(career)}`

const syllabusAddress = (career: string, syllabus: string): string => `${careerAddress(career)}&silabo=${encodeURIComponent(syllabus)}`

const published = (total: number): string => (total === 0 ? "Aún no hay sílabos" : total === 1 ? "1 sílabo" : `${total} sílabos`)

function BackLink({ href, children }: { href: string; children: string }) {
  const router = useRouter()

  return (
    <Button type="button" variant="link" size="sm" className="h-auto self-start px-0 text-brand-foreground" onClick={() => goBack(router, href)}>
      <ArrowLeft aria-hidden="true" />
      {children}
    </Button>
  )
}

function Hero({ title, detail, back, children }: { title: string; detail?: string; back?: ReactNode; children?: ReactNode }) {
  return (
    <section className="relative overflow-hidden bg-brand-surface text-brand-foreground">
      <Image src="/ueb-campus-login.webp" alt="" fill sizes="100vw" unoptimized className="object-cover" />
      <div className="absolute inset-0 bg-brand-surface/75" aria-hidden="true" />
      <div className={`${PAGE} relative flex flex-col items-center gap-4 py-10 text-center md:py-14`}>
        {back}
        <h1 className="text-3xl font-semibold tracking-tight text-balance md:text-4xl">{title}</h1>
        {detail ? <p className="text-brand-foreground/90 text-balance">{detail}</p> : null}
        {children}
      </div>
    </section>
  )
}

function SearchBox({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="relative w-full max-w-xl">
      <Search className="pointer-events-none absolute top-1/2 left-3 z-1 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input type="search" className="bg-card pl-9 text-foreground shadow-menu" aria-label={label} placeholder={label} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  )
}

function FacultyLogo({ logo }: { logo: string | null }) {
  return (
    <span className="flex h-14 w-40 shrink-0 items-center justify-center rounded-lg bg-brand-logo-surface p-2">
      {logo ? <Image src={logo} alt="" width={144} height={44} unoptimized className="max-h-full w-auto object-contain" /> : <GraduationCap className="size-7 text-(--brand-blue)" aria-hidden="true" />}
    </span>
  )
}

function Loading() {
  return (
    <div className={`${PAGE} flex flex-col gap-4 py-8`} aria-busy="true">
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-52 w-full" />
    </div>
  )
}

function Failed({ error, fallback, onRetry }: { error: unknown; fallback: string; onRetry: () => void }) {
  return (
    <div className={`${PAGE} py-8`}>
      <LoadErrorState message={errorMessage(error, fallback)} onRetry={onRetry} />
    </div>
  )
}

const counted = (total: number, one: string, many: string): string => (total === 1 ? `1 ${one}` : `${total} ${many}`)

function useFaculties() {
  return useQuery({ queryKey: ["public-faculties"], queryFn: getPublicFaculties, retry: false })
}

function CardLink({ href, children, note, muted = false }: { href: string; children: ReactNode; note: string; muted?: boolean }) {
  return (
    <li>
      <Link href={href} className="group block h-full rounded-lg focus-ring">
        <Card className={`h-full gap-3 p-5 ${HOVER_CARD}`}>
          {children}
          <span className="mt-auto flex items-center justify-between gap-2 text-sm">
            <span className={muted ? "text-muted-foreground" : "font-medium text-primary-readable"}>{note}</span>
            <ArrowRight className="size-4 text-muted-foreground transition-transform duration-250 group-hover:translate-x-1" aria-hidden="true" />
          </span>
        </Card>
      </Link>
    </li>
  )
}

const CARD_GRID = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"

function Faculties() {
  const query = useFaculties()

  if (query.isError) return <Failed error={query.error} fallback="No se pudieron cargar las facultades" onRetry={() => void query.refetch()} />
  if (!query.data) return <Loading />
  const { period, faculties } = query.data

  return (
    <>
      <Hero title="Sílabos de la universidad" detail={period ? `Periodo ${period.code}` : undefined} />
      <div className={`${PAGE} py-8`}>
        {faculties.length === 0 ? <EmptyState title="Todavía no hay facultades" /> : (
          <ul className={CARD_GRID} aria-label="Facultades">
            {faculties.map((faculty) => (
              <CardLink key={faculty.id} href={facultyAddress(faculty.id)} note={counted(faculty.careers.length, "carrera", "carreras")} muted={faculty.careers.length === 0}>
                <FacultyLogo logo={faculty.logo} />
                <span className="text-lg font-semibold text-balance group-hover:text-primary-readable">{faculty.name}</span>
              </CardLink>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}

function Careers({ faculty }: { faculty: string }) {
  const query = useFaculties()
  const found = query.data?.faculties.find((item) => item.id === faculty)
  const careers = found?.careers ?? []

  if (query.isError) return <Failed error={query.error} fallback="No se pudieron cargar las carreras" onRetry={() => void query.refetch()} />
  if (!query.data) return <Loading />

  return (
    <>
      <Hero title={found?.name ?? "Facultad"} detail={query.data.period ? `Periodo ${query.data.period.code}` : undefined} back={<BackLink href={paths.publicSyllabi}>Facultades</BackLink>} />
      <div className={`${PAGE} py-8`}>
        {careers.length === 0 ? <EmptyState title="Todavía no hay carreras" /> : (
          <ul className={CARD_GRID} aria-label="Carreras">
            {careers.map((career) => (
              <CardLink key={career.id} href={careerAddress(career.id)} note={published(career.syllabi)} muted={career.syllabi === 0}>
                <span className="flex size-11 items-center justify-center rounded-lg bg-primary/10 text-primary-readable">
                  <GraduationCap className="size-6" aria-hidden="true" />
                </span>
                <span className="text-lg font-semibold text-balance group-hover:text-primary-readable">{career.name}</span>
              </CardLink>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}

function useCareerSubjects(career: string) {
  return useQuery({ queryKey: ["public-career-subjects", career], queryFn: () => getPublicCareerSubjects(career), retry: false })
}

type Subject = { code: string; name: string; parallels: PublicSubject[] }

type Cycle = { cycle: number; subjects: Subject[] }

function byCycle(rows: PublicSubject[]): Cycle[] {
  const cycles = new Map<number, Map<string, Subject>>()
  for (const row of rows) {
    const subjects = cycles.get(row.cycle) ?? new Map<string, Subject>()
    const subject = subjects.get(row.code) ?? { code: row.code, name: row.subject, parallels: [] }
    if (row.parallel !== null) subject.parallels.push(row)
    subjects.set(row.code, subject)
    cycles.set(row.cycle, subjects)
  }
  return [...cycles].map(([cycle, subjects]) => ({ cycle, subjects: [...subjects.values()] }))
}

const CHIP = "inline-flex h-8 min-w-8 items-center justify-center rounded-full px-2 text-sm font-semibold focus-ring"

function Parallel({ career, row }: { career: string; row: PublicSubject }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {row.syllabus === null ? (
          <button type="button" aria-disabled="true" aria-label={`Paralelo ${row.parallel}: sílabo no publicado`} className={`${CHIP} cursor-default border border-dashed text-muted-foreground`}>{row.parallel}</button>
        ) : (
          <Link href={syllabusAddress(career, row.syllabus)} aria-label={`${row.subject}, Paralelo ${row.parallel}`} className={`${CHIP} bg-primary text-primary-foreground transition-[scale] duration-200 hover:scale-110`}>{row.parallel}</Link>
        )}
      </TooltipTrigger>
      <TooltipContent>{row.syllabus === null ? "Sílabo no publicado" : "Ver el sílabo"}</TooltipContent>
    </Tooltip>
  )
}

function CareerSubjects({ career }: { career: string }) {
  const query = useCareerSubjects(career)
  const filter = useClientFilter(query.data?.subjects ?? NO_SUBJECTS, subjectText, undefined, true)
  const params = useSearchParams()
  const [chosen, setChosen] = useState(() => params.get("malla"))

  if (query.isError) return <Failed error={query.error} fallback="No se pudieron cargar las materias" onRetry={() => void query.refetch()} />
  if (!query.data) return <Loading />
  const { curricula } = query.data
  const curriculum = curricula.find((item) => item.id === chosen) ?? curricula[0]
  const cycles = byCycle(filter.items.filter((row) => row.curriculum === curriculum?.id))
  const choose = (value: string): void => {
    setChosen(value)
    mergeUrlParams({ malla: value })
  }

  return (
    <>
      <Hero title={query.data.career} detail={query.data.period ? `${query.data.faculty} · Periodo ${query.data.period.code}` : query.data.faculty} back={<BackLink href={paths.publicSyllabi}>Carreras</BackLink>}>
        <SearchBox label="Buscar por materia o código" value={filter.search} onChange={filter.setSearch} />
      </Hero>
      <div className={`${PAGE} flex flex-col gap-8 py-8`}>
        {curricula.length > 1 && curriculum ? (
          <div className="w-full max-w-96">
            <Select value={curriculum.id} onValueChange={choose}>
              <SelectTrigger aria-label="Malla" className="w-full bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {curricula.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      Malla {item.code} · {studyModalityLabel(item.modality)}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        ) : null}
        {cycles.length === 0 ? <EmptyState title={query.data.subjects.length === 0 ? "Todavía no hay materias" : "Ninguna materia coincide con la búsqueda"} /> : cycles.map(({ cycle, subjects }) => (
          <section key={cycle} className="flex flex-col gap-3" aria-label={`Ciclo ${cycle}`}>
            <h2 className="border-b-2 border-primary-readable/25 pb-2 text-lg font-semibold">Ciclo {cycle}</h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {subjects.map((subject) => (
                <li key={subject.code}>
                  <Card className={`h-full gap-3 p-4 ${subject.parallels.some((row) => row.syllabus !== null) ? HOVER_CARD : ""}`}>
                    <span className="flex flex-col gap-0.5">
                      <span className="font-semibold text-balance">{subject.name}</span>
                      <span className="text-sm text-muted-foreground">{subject.code}</span>
                    </span>
                    <span className="mt-auto flex flex-wrap items-center gap-2">
                      {subject.parallels.length === 0 ? <span className="text-sm text-muted-foreground">No hay sílabo publicado</span> : (
                        <>
                          <span className="text-sm text-muted-foreground">{subject.parallels.length === 1 ? "Paralelo:" : "Paralelos:"}</span>
                          {subject.parallels.map((row) => <Parallel key={row.key} career={career} row={row} />)}
                        </>
                      )}
                    </span>
                  </Card>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  )
}

const fileName = (row: PublicSubject | undefined): string => (row ? `Sílabo ${row.subject} ${row.parallel}` : "Sílabo")

function SyllabusDocument({ career, syllabus }: { career: string; syllabus: string }) {
  const list = useCareerSubjects(career)
  const found = list.data?.subjects.find((item) => item.syllabus === syllabus)
  const queryKey = ["public-syllabus-pdf", syllabus]
  const load = () => getPublicSyllabusPdf(syllabus)
  const pdf = useQuery({ queryKey, queryFn: load, enabled: false })

  return (
    <>
      <Hero title={found?.subject ?? "Sílabo"} detail={found ? `${found.code} · Paralelo ${found.parallel}` : undefined} back={<BackLink href={careerAddress(career)}>Materias de la carrera</BackLink>}>
        {found && pdf.data ? <DownloadPdfButton queryKey={queryKey} load={load} fileName={fileName(found)} /> : null}
      </Hero>
      <div className={`${PAGE} py-8`}>
        <DocumentPdf queryKey={queryKey} load={load} title={fileName(found)} missing={<EmptyState title="Este sílabo no está disponible" />} />
      </div>
    </>
  )
}

function Content() {
  const params = useSearchParams()
  const faculty = params.get("facultad")
  const career = params.get("carrera")
  const syllabus = params.get("silabo")

  if (career && syllabus) return <SyllabusDocument career={career} syllabus={syllabus} />
  if (career) return <CareerSubjects key={career} career={career} />
  if (faculty) return <Careers key={faculty} faculty={faculty} />
  return <Faculties />
}

export default function PublicSyllabiPage() {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="flex items-center justify-between gap-3 border-b-2 border-navbar-border bg-sidebar px-4 py-3 text-sidebar-foreground">
        <InstitutionalLogo />
        <div className="flex items-center gap-2">
          <AppearanceToggle />
          <Button asChild variant="secondary">
            <Link href={paths.login}>
              <LogIn data-icon="inline-start" aria-hidden="true" />
              Iniciar sesión
            </Link>
          </Button>
        </div>
      </header>
      <main id="contenido" tabIndex={-1} className="flex flex-1 flex-col outline-hidden">
        <Suspense fallback={<Loading />}>
          <Content />
        </Suspense>
      </main>
    </div>
  )
}
