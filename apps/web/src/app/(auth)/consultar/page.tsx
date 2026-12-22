"use client"

import { useQuery } from "@tanstack/react-query"
import { ArrowLeft, LogIn, Search } from "lucide-react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, type ReactNode } from "react"
import { getPublicCareers, getPublicCareerSyllabi, getPublicSyllabusPdf, type PublicCareer, type PublicSyllabus } from "@/api/publicSyllabi"
import { AppearanceToggle } from "@/components/AppearanceToggle"
import { InstitutionalLogo } from "@/components/InstitutionalLogo"
import { DocumentPdf } from "@/components/domain/DocumentPdf"
import { DownloadPdfButton } from "@/components/domain/DownloadPdfButton"
import { EmptyState } from "@/components/domain/EmptyState"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { TableCardLine } from "@/components/domain/TableCardLine"
import { TablePagination } from "@/components/domain/TablePagination"
import { SortableHead, SortSelect, SortStatus } from "@/components/domain/TableSort"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableEmpty, TableHeader, TableRow } from "@/components/ui/table"
import { useClientFilter } from "@/composables/useClientFilter"
import { useClientPagination } from "@/composables/useClientPagination"
import { useTableSort, type SortColumns } from "@/composables/useTableSort"
import { goBack } from "@/lib/goBack"
import { paths } from "@/lib/routes"
import { errorMessage } from "@/lib/queryClient"
import { activateRow, clickableRowClass, rowLinkClass } from "@/lib/rowActivation"

const NO_CAREERS: PublicCareer[] = []
const NO_SYLLABI: PublicSyllabus[] = []

const careerText = (career: PublicCareer) => [career.name, career.faculty]
const syllabusText = (syllabus: PublicSyllabus) => [syllabus.subject, syllabus.code]

const SORT_COLUMNS = {
  subject: { label: "Asignatura", value: (syllabus: PublicSyllabus) => syllabus.subject },
  cycle: { label: "Ciclo", type: "number", value: (syllabus: PublicSyllabus) => syllabus.cycle },
  parallel: { label: "Paralelo", value: (syllabus: PublicSyllabus) => syllabus.parallel },
} satisfies SortColumns<PublicSyllabus>

const careerAddress = (career: string): string => `${paths.publicSyllabi}?carrera=${encodeURIComponent(career)}`

const syllabusAddress = (career: string, syllabus: string): string => `${careerAddress(career)}&silabo=${encodeURIComponent(syllabus)}`

function BackLink({ href, children }: { href: string; children: string }) {
  const router = useRouter()

  return (
    <Button type="button" variant="link" size="sm" className="h-auto self-start px-0" onClick={() => goBack(router, href)}>
      <ArrowLeft aria-hidden="true" />
      {children}
    </Button>
  )
}

function Heading({ title, detail, action }: { title: string; detail?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
        {detail ? <p className="text-sm text-muted-foreground">{detail}</p> : null}
      </div>
      {action}
    </div>
  )
}

function SearchBox({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input type="search" className="pl-9" aria-label={label} placeholder={label} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  )
}

function Loading() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-(--control-height) w-full" />
      <Skeleton className="h-60 w-full" />
    </div>
  )
}

function Careers() {
  const query = useQuery({ queryKey: ["public-careers"], queryFn: getPublicCareers, retry: false })
  const filter = useClientFilter(query.data?.careers ?? NO_CAREERS, careerText, undefined, true)

  if (query.isError) return <LoadErrorState message={errorMessage(query.error, "No se pudieron cargar las carreras")} onRetry={() => void query.refetch()} />
  if (!query.data) return <Loading />
  const { period, careers } = query.data
  if (!period || careers.length === 0) return <EmptyState title="Todavía no hay sílabos aprobados" />
  const found = filter.items

  return (
    <>
      <Heading title="Sílabos aprobados" detail={`Periodo ${period.code}. Elija una carrera`} />
      <SearchBox label="Buscar carrera o facultad" value={filter.search} onChange={filter.setSearch} />
      {found.length === 0 ? <EmptyState title="Ninguna carrera coincide con la búsqueda" /> : (
        <ul className="grid gap-3 sm:grid-cols-2" aria-label="Carreras">
          {found.map((career) => (
            <li key={career.id}>
              <Link href={careerAddress(career.id)} className="block h-full rounded-lg focus-ring">
                <Card className="h-full gap-1 p-4 transition-[border-color] hover:border-primary-readable">
                  <span className="font-semibold">{career.name}</span>
                  <span className="text-sm text-muted-foreground">{career.faculty}</span>
                  <span className="text-sm text-muted-foreground">{career.syllabi === 1 ? "1 sílabo" : `${career.syllabi} sílabos`}</span>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function useCareerSyllabi(career: string) {
  return useQuery({ queryKey: ["public-career-syllabi", career], queryFn: () => getPublicCareerSyllabi(career), retry: false })
}

function CareerSyllabi({ career }: { career: string }) {
  const router = useRouter()
  const query = useCareerSyllabi(career)
  const filter = useClientFilter(query.data?.syllabi ?? NO_SYLLABI, syllabusText, undefined, true)
  const sort = useTableSort(filter.items, SORT_COLUMNS, true)
  const page = useClientPagination(sort.items, 20, `${filter.criteria}|${sort.criteria}`, true)

  if (query.isError) {
    return (
      <>
        <BackLink href={paths.publicSyllabi}>Carreras</BackLink>
        <LoadErrorState message={errorMessage(query.error, "No se pudieron cargar los sílabos")} onRetry={() => void query.refetch()} />
      </>
    )
  }
  if (!query.data) return <Loading />

  return (
    <>
      <BackLink href={paths.publicSyllabi}>Carreras</BackLink>
      <Heading title={query.data.career} detail={`Periodo ${query.data.period.code}`} />
      <SearchBox label="Buscar por asignatura o código" value={filter.search} onChange={filter.setSearch} />
      <SortSelect sort={sort} inputId="public-syllabi-sort" />
      <Table label="Sílabos de la carrera">
        <TableHeader>
          <TableRow>
            <SortableHead sort={sort} column="subject">Asignatura</SortableHead>
            <SortableHead sort={sort} column="cycle">Ciclo</SortableHead>
            <SortableHead sort={sort} column="parallel">Paralelo</SortableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {page.items.map((syllabus) => (
            <TableRow key={syllabus.id} className={clickableRowClass} onClick={(event) => activateRow(event.nativeEvent, () => router.push(syllabusAddress(career, syllabus.id)))}>
              <TableCell className="whitespace-normal">
                <Link href={syllabusAddress(career, syllabus.id)} className={rowLinkClass}>{syllabus.subject}</Link>
                <span className="block text-sm text-muted-foreground">{syllabus.code}</span>
                <TableCardLine>Ciclo {syllabus.cycle} · Paralelo {syllabus.parallel}</TableCardLine>
              </TableCell>
              <TableCell data-card-hide="true">{syllabus.cycle}</TableCell>
              <TableCell data-card-hide="true">{syllabus.parallel}</TableCell>
            </TableRow>
          ))}
          {page.items.length === 0 ? <TableEmpty colSpan={3}>Ninguna asignatura coincide con la búsqueda</TableEmpty> : null}
        </TableBody>
      </Table>
      <SortStatus sort={sort} />
      <TablePagination meta={page.meta} label="Paginación de los sílabos" onPageChange={page.setPage} />
    </>
  )
}

const fileName = (syllabus: PublicSyllabus | undefined): string => (syllabus ? `Sílabo ${syllabus.subject} ${syllabus.parallel}` : "Sílabo")

function SyllabusDocument({ career, syllabus }: { career: string; syllabus: string }) {
  const list = useCareerSyllabi(career)
  const found = list.data?.syllabi.find((item) => item.id === syllabus)
  const queryKey = ["public-syllabus-pdf", syllabus]
  const load = () => getPublicSyllabusPdf(syllabus)
  const pdf = useQuery({ queryKey, queryFn: load, enabled: false })

  return (
    <>
      <BackLink href={careerAddress(career)}>Sílabos de la carrera</BackLink>
      <Heading
        title={found?.subject ?? "Sílabo"}
        detail={found ? `${found.code} · Paralelo ${found.parallel}` : undefined}
        action={found && pdf.data ? <DownloadPdfButton queryKey={queryKey} load={load} fileName={fileName(found)} /> : undefined}
      />
      <DocumentPdf queryKey={queryKey} load={load} title={fileName(found)} missing={<EmptyState title="Este sílabo no está disponible" />} />
    </>
  )
}

function Content() {
  const params = useSearchParams()
  const career = params.get("carrera")
  const syllabus = params.get("silabo")

  if (career && syllabus) return <SyllabusDocument career={career} syllabus={syllabus} />
  if (career) return <CareerSyllabi key={career} career={career} />
  return <Careers />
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
      <main id="contenido" tabIndex={-1} className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-4 outline-hidden md:p-8">
        <Suspense fallback={<Loading />}>
          <Content />
        </Suspense>
      </main>
    </div>
  )
}
