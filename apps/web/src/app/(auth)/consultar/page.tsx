"use client"

import { useQuery } from "@tanstack/react-query"
import { ArrowLeft, ArrowRight, FileText, GraduationCap, LogIn, Search } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, type ReactNode } from "react"
import { getPublicCareerSubjects, getPublicFaculties, getPublicSyllabusPdf, type PublicFaculty, type PublicSubject } from "@/api/publicSyllabi"
import { AppearanceToggle } from "@/components/AppearanceToggle"
import { InstitutionalLogo } from "@/components/InstitutionalLogo"
import { DocumentPdf } from "@/components/domain/DocumentPdf"
import { DownloadPdfButton } from "@/components/domain/DownloadPdfButton"
import { EmptyState } from "@/components/domain/EmptyState"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { useClientFilter } from "@/composables/useClientFilter"
import { goBack } from "@/lib/goBack"
import { errorMessage } from "@/lib/queryClient"
import { paths } from "@/lib/routes"

const NO_FACULTIES: PublicFaculty[] = []
const NO_SUBJECTS: PublicSubject[] = []

const PAGE = "mx-auto w-full max-w-6xl px-4 md:px-8"

const HOVER_CARD = "transition-[translate,border-color,box-shadow] duration-250 hover:-translate-y-1 hover:border-primary-readable hover:ring-2 hover:ring-primary-readable/15 motion-reduce:hover:translate-y-0"

const facultyText = (faculty: PublicFaculty) => [faculty.name, ...faculty.careers.map((career) => career.name)]
const subjectText = (subject: PublicSubject) => [subject.subject, subject.code]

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

function Faculties() {
  const query = useQuery({ queryKey: ["public-faculties"], queryFn: getPublicFaculties, retry: false })
  const filter = useClientFilter(query.data?.faculties ?? NO_FACULTIES, facultyText, undefined, true)

  if (query.isError) return <Failed error={query.error} fallback="No se pudieron cargar las carreras" onRetry={() => void query.refetch()} />
  if (!query.data) return <Loading />
  const { period } = query.data

  return (
    <>
      <Hero title="Sílabos de la universidad" detail={period ? `Periodo ${period.code}. Busque su carrera y abra el sílabo de su materia` : "Busque su carrera para ver sus materias"}>
        <SearchBox label="Buscar carrera o facultad" value={filter.search} onChange={filter.setSearch} />
      </Hero>
      <div className={`${PAGE} flex flex-col gap-10 py-8`}>
        {filter.items.length === 0 ? <EmptyState title="Ninguna carrera coincide con la búsqueda" /> : filter.items.map((faculty) => (
          <section key={faculty.id} className="flex flex-col gap-4" aria-label={faculty.name}>
            <div className="flex flex-wrap items-center gap-4 border-b-2 border-primary-readable/25 pb-3">
              <FacultyLogo logo={faculty.logo} />
              <h2 className="text-xl font-semibold text-balance">{faculty.name}</h2>
            </div>
            {faculty.careers.length === 0 ? <p className="text-sm text-muted-foreground">Todavía no hay carreras</p> : (
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {faculty.careers.map((career) => (
                  <li key={career.id}>
                    <Link href={careerAddress(career.id)} className="group block h-full rounded-lg focus-ring">
                      <Card className={`h-full gap-3 p-5 ${HOVER_CARD}`}>
                        <span className="flex size-11 items-center justify-center rounded-lg bg-primary/10 text-primary-readable">
                          <GraduationCap className="size-6" aria-hidden="true" />
                        </span>
                        <span className="text-lg font-semibold text-balance group-hover:text-primary-readable">{career.name}</span>
                        <span className="mt-auto flex items-center justify-between gap-2 text-sm">
                          <span className={career.syllabi === 0 ? "text-muted-foreground" : "font-medium text-primary-readable"}>{published(career.syllabi)}</span>
                          <ArrowRight className="size-4 text-muted-foreground transition-transform duration-250 group-hover:translate-x-1" aria-hidden="true" />
                        </span>
                      </Card>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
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

function Parallel({ career, row }: { career: string; row: PublicSubject }) {
  const label = `Paralelo ${row.parallel}`
  if (row.syllabus === null) return <span className="rounded-md border border-dashed px-3 py-1.5 text-sm text-muted-foreground">{label} · no publicado</span>

  return (
    <Button asChild size="sm">
      <Link href={syllabusAddress(career, row.syllabus)} aria-label={`${row.subject}, ${label}`}>
        <FileText data-icon="inline-start" aria-hidden="true" />
        {label}
      </Link>
    </Button>
  )
}

function CareerSubjects({ career }: { career: string }) {
  const query = useCareerSubjects(career)
  const filter = useClientFilter(query.data?.subjects ?? NO_SUBJECTS, subjectText, undefined, true)

  if (query.isError) return <Failed error={query.error} fallback="No se pudieron cargar las materias" onRetry={() => void query.refetch()} />
  if (!query.data) return <Loading />
  const cycles = byCycle(filter.items)

  return (
    <>
      <Hero title={query.data.career} detail={query.data.period ? `${query.data.faculty} · Periodo ${query.data.period.code}` : query.data.faculty} back={<BackLink href={paths.publicSyllabi}>Carreras</BackLink>}>
        <SearchBox label="Buscar por materia o código" value={filter.search} onChange={filter.setSearch} />
      </Hero>
      <div className={`${PAGE} flex flex-col gap-8 py-8`}>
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
                      {subject.parallels.length === 0 ? <span className="text-sm text-muted-foreground">No hay sílabo publicado</span> : subject.parallels.map((row) => <Parallel key={row.key} career={career} row={row} />)}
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
  const career = params.get("carrera")
  const syllabus = params.get("silabo")

  if (career && syllabus) return <SyllabusDocument career={career} syllabus={syllabus} />
  if (career) return <CareerSubjects key={career} career={career} />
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
