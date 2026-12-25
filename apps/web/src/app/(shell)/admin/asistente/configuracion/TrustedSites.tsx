"use client"

import { Plus, X } from "lucide-react"
import type { KeyboardEvent, Ref } from "react"
import { TRUSTED_SITES_MAX, TRUSTED_SITES_TOO_MANY, trustedSiteHost } from "@silabos/shared/schemas/operations"
import { Button } from "@/components/ui/button"
import { Field, FieldError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { withoutFinalPeriod } from "@/lib/utils"

/** Lo escrito en el cuadro, como página de la lista, o por qué no puede entrar. */
export function siteToAdd(text: string, sites: string[]): { host: string } | { problem: string } {
  const host = trustedSiteHost(text)
  if (host === null) return { problem: "Escriba una dirección válida (ejemplo: scielo.org)" }
  if (sites.includes(host)) return { problem: "Esa página ya está en la lista" }
  return sites.length >= TRUSTED_SITES_MAX ? { problem: withoutFinalPeriod(TRUSTED_SITES_TOO_MANY) } : { host }
}

type TrustedSitesProps = {
  ref: Ref<HTMLInputElement>
  sites: string[]
  text: string
  error: string | null
  onType: (text: string) => void
  onAdd: () => void
  onRemove: (site: string) => void
}

export function TrustedSites({ ref, sites, text, error, onType, onAdd, onRemove }: TrustedSitesProps) {
  const addOnEnter = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key !== "Enter") return
    event.preventDefault()
    onAdd()
  }

  return (
    <Field data-invalid={error !== null}>
      {sites.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sin páginas, no busca en internet</p>
      ) : (
        <ul className="flex flex-wrap gap-2" aria-label="Páginas confiables">
          {sites.map((site) => (
            <li key={site} data-slot="trusted-site" className="flex max-w-full items-center gap-1 rounded-md border bg-muted py-1 pr-1 pl-2.5 text-sm">
              <span className="min-w-0 truncate">{site}</span>
              <Button type="button" variant="ghost" size="icon-sm" className="size-6" aria-label={`Quitar ${site}`} onClick={() => onRemove(site)}>
                <X aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex max-w-md gap-2">
        <Input ref={ref} id="settings-trusted-site" value={text} placeholder="Ej. scielo.org" autoComplete="off" className="min-w-0 flex-1" aria-label="Página confiable" onKeyDown={addOnEnter} onChange={(event) => onType(event.target.value)} />
        <Button type="button" variant="outline" onClick={onAdd}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Agregar
        </Button>
      </div>
      {error ? <FieldError errors={[error]} /> : null}
    </Field>
  )
}
