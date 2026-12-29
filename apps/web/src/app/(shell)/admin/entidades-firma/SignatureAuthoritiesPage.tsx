"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { RefreshCw } from "lucide-react"
import { checkSignatureAuthorities, type AuthorityEntity, type AuthorityState, type ChangedAuthority, type SignatureAuthorities } from "@/api/signatureAuthorities"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { TableCardLine } from "@/components/domain/TableCardLine"
import { TablePagination } from "@/components/domain/TablePagination"
import { SortableHead, SortStatus } from "@/components/domain/TableSort"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Table, TableBody, TableCell, TableEmpty, TableHeader, TableRow } from "@/components/ui/table"
import { useClientFilter } from "@/composables/useClientFilter"
import { useClientPagination } from "@/composables/useClientPagination"
import { useTableSort, type SortColumns } from "@/composables/useTableSort"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { queryErrorMessage } from "@/lib/queryClient"
import { toast } from "@/lib/toast"
import { withoutFinalPeriod } from "@/lib/utils"
import { signatureAuthoritiesKey, signatureAuthoritiesQuery } from "@/queries/signatureAuthorities"

const NO_ENTITIES: AuthorityEntity[] = []
const NO_FILTERS = {}
const CHECK_FAILED = "No se pudo comprobar la lista de entidades"

const STATES: Record<AuthorityState, { label: string; variant: "success" | "warning" | "destructive" }> = {
  vigente: { label: "Vigente", variant: "success" },
  por_vencer: { label: "Por vencer", variant: "warning" },
  vencida: { label: "Vencida", variant: "destructive" },
}

const searchable = (entity: AuthorityEntity): string[] => [entity.name]
const day = (date: string): string => formatDateDisplay(date, { dateStyle: "medium" })
const moment = (date: string): string => formatDateDisplay(date, { dateStyle: "medium", timeStyle: "short" })
const amount = (count: number): string => (count === 1 ? "1 certificado" : `${count} certificados`)

const SORT_COLUMNS = {
  name: { label: "Entidad", value: (row: AuthorityEntity) => row.name },
  certificates: { label: "Certificados", type: "number", value: (row: AuthorityEntity) => row.certificates },
  valid_to: { label: "Vigencia", type: "date", value: (row: AuthorityEntity) => row.valid_to },
  state: { label: "Estado", value: (row: AuthorityEntity) => STATES[row.state].label },
} satisfies SortColumns<AuthorityEntity>

function Changes({ title, items }: { title: string; items: ChangedAuthority[] }) {
  if (items.length === 0) return null
  return (
    <div>
      <p>{title}</p>
      <ul className="list-disc pl-5">
        {items.map(({ entity, name }, index) => (
          <li key={`${name}-${index}`} className="wrap-anywhere">
            {entity} · {name}
          </li>
        ))}
      </ul>
    </div>
  )
}

function CheckResult({ data }: { data: SignatureAuthorities }) {
  const { checked_at: checked, failed_at: failed, missing, withdrawn } = data
  const changed = missing.length + withdrawn.length > 0
  return (
    <div data-tour="authorities-result" className="flex flex-col gap-3">
      {failed ? <FeedbackAlert variant="default" message={`La lista oficial no estuvo disponible el ${withoutFinalPeriod(moment(failed))}. La comprobación se repetirá automáticamente`} /> : null}
      {checked === null ? (
        failed ? null : <FeedbackAlert variant="default" message="La lista aún no se ha comparado con la oficial de FirmaEC" />
      ) : changed ? (
        <FeedbackAlert title="La lista no coincide con la oficial de FirmaEC" message={`Solicite su actualización a soporte técnico. Última comprobación: ${moment(checked)}`}>
          <Changes title={`En la lista oficial y no en esta: ${amount(missing.length)}`} items={missing} />
          <Changes title={`Retirados de la lista oficial: ${amount(withdrawn.length)}`} items={withdrawn} />
        </FeedbackAlert>
      ) : (
        <FeedbackAlert variant="default" message={`La lista coincide con la oficial de FirmaEC. Última comprobación: ${moment(checked)}`} />
      )}
    </div>
  )
}

export default function SignatureAuthoritiesPage() {
  const queryClient = useQueryClient()
  const query = useQuery(signatureAuthoritiesQuery())
  const data = query.data ?? null
  const error = queryErrorMessage(query, "No se pudieron cargar las entidades de firma")
  const check = useMutation({
    mutationFn: checkSignatureAuthorities,
    onSuccess: (result) => {
      queryClient.setQueryData(signatureAuthoritiesKey, result)
      if (result.failed_at) toast.error(CHECK_FAILED)
      else toast.success("Comprobación finalizada")
    },
    onError: () => toast.error(CHECK_FAILED),
  })
  const filter = useClientFilter(data?.entities ?? NO_ENTITIES, searchable, NO_FILTERS, true)
  const sort = useTableSort(filter.items, SORT_COLUMNS)
  const { items, meta, setPage } = useClientPagination(sort.items, 20, `${filter.criteria}|${sort.criteria}`, true)

  return (
    <PageFrame
      title="Entidades de firma"
      size="standard"
      loading={!data && !error}
      actions={
        <Button type="button" disabled={!data || check.isPending} onClick={() => check.mutate()}>
          {check.isPending ? <Spinner data-icon="inline-start" /> : <RefreshCw data-icon="inline-start" aria-hidden="true" />}
          Comprobar ahora
        </Button>
      }
    >
      {error ? <LoadErrorState message={error} onRetry={() => void query.refetch()} /> : null}
      {!data && !error ? <LoadingSkeleton columns={4} centered={[2]} cardLines={1} cardFields={2} /> : null}
      {data && !error ? (
        <div className="flex flex-col gap-4">
          <CheckResult data={data} />
          <ClientFilterBar filter={filter} inputId="signature-authorities-search" label="Buscar entidad" placeholder="Buscar entidad" sort={sort} />
          <SortStatus sort={sort} />
          <Table label="Entidades de firma" className="sm:[&_td]:px-4! sm:[&_th_button]:px-4!">
            <TableHeader>
              <TableRow>
                <SortableHead sort={sort} column="name">Entidad</SortableHead>
                <SortableHead sort={sort} column="certificates" className="text-center">Certificados</SortableHead>
                <SortableHead sort={sort} column="valid_to">Vigente hasta</SortableHead>
                <SortableHead sort={sort} column="state">Estado</SortableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((row) => (
                <TableRow key={row.name}>
                  <TableCell>
                    {row.name}
                    <TableCardLine>Vigente hasta: {day(row.valid_to)}</TableCardLine>
                  </TableCell>
                  <TableCell className="text-center tabular-nums">{row.certificates}</TableCell>
                  <TableCell data-card-hide="true">{day(row.valid_to)}</TableCell>
                  <TableCell>
                    <Badge variant={STATES[row.state].variant}>{STATES[row.state].label}</Badge>
                  </TableCell>
                </TableRow>
              ))}
              {items.length === 0 ? <TableEmpty colSpan={4}>Ninguna entidad coincide con la búsqueda</TableEmpty> : null}
            </TableBody>
          </Table>
          <TablePagination meta={meta} label="Paginación de las entidades de firma" onPageChange={setPage} />
        </div>
      ) : null}
    </PageFrame>
  )
}
