"use client"

import { Plus, RotateCcw, Save, Trash2 } from "lucide-react"
import { useQueryClient } from "@tanstack/react-query"
import { useRef, useState, type FormEvent, type KeyboardEvent } from "react"
import { DEFAULT_INSTRUCTIONS, INSTRUCTION_MAX, INSTRUCTION_PARTS, type AssistantInstructions, type InstructionPart } from "@silabos/shared/lib/assistantInstructions"
import { ASSISTANT_PROVIDER_NAMES, ASSISTANT_PROVIDERS, assistantProviderFrom, type AssistantProvider } from "@silabos/shared/lib/assistantProviders"
import { TRUSTED_SITES_MAX, TRUSTED_SITES_TOO_MANY, trustedSiteHost } from "@silabos/shared/schemas/operations"
import { updateSystemSettings } from "@/api/systemSettings"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { FormDialogActions } from "@/components/domain/FormDialogActions"
import type { SettingsNode } from "@/components/domain/settings/assistantFlowLayout"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/lib/toast"
import { withoutFinalPeriod } from "@/lib/utils"
import { configurationKeys } from "@/queries/configuration"
import { NO_FAILURE, settingsFailure } from "./settingsFailure"

export type TeacherAssistantForm = { enabled: boolean; trusted_sites: string[]; provider: AssistantProvider; instructions: AssistantInstructions }

const INVALID_SITE = "Escriba una dirección válida (ejemplo: scielo.org)"
const REPEATED_SITE = "Esa página ya está en la lista"
const TOO_MANY_SITES = withoutFinalPeriod(TRUSTED_SITES_TOO_MANY)

const FIELD_OF_NODE = { asistente: "enabled", modelo: "provider", instrucciones: "instructions", internet: "trusted_sites" } as const satisfies Record<SettingsNode, keyof TeacherAssistantForm>

type AssistantNodeFormProps = {
  node: SettingsNode
  saved: TeacherAssistantForm
  providersReady: readonly AssistantProvider[]
  close: () => void
}

export function AssistantNodeForm({ node, saved, providersReady, close }: AssistantNodeFormProps) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState(saved)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState(NO_FAILURE)
  const [part, setPart] = useState<InstructionPart>("rol")
  const [siteDraft, setSiteDraft] = useState("")
  const [siteError, setSiteError] = useState<string | null>(null)
  const siteInput = useRef<HTMLInputElement>(null)

  const field = FIELD_OF_NODE[node]
  const fieldError = failure.fields[field]
  const generalError = failure.message ?? (fieldError ? null : (Object.values(failure.fields)[0] ?? null))
  const siteMessage = siteError ?? (node === "internet" ? fieldError : undefined)
  const providersWithoutKey = ASSISTANT_PROVIDERS.filter((provider) => !providersReady.includes(provider)).map((provider) => ASSISTANT_PROVIDER_NAMES[provider])
  const openPart = INSTRUCTION_PARTS.find(({ clave }) => clave === part)!

  const withTypedSite = (): string[] | null => {
    const host = trustedSiteHost(siteDraft)
    const sites = draft.trusted_sites
    const problem = host === null ? INVALID_SITE : sites.includes(host) ? REPEATED_SITE : sites.length >= TRUSTED_SITES_MAX ? TOO_MANY_SITES : null
    if (host === null || problem !== null) {
      setSiteError(problem)
      siteInput.current?.focus()
      return null
    }
    const next = [...sites, host]
    setDraft((previous) => ({ ...previous, trusted_sites: next }))
    setSiteDraft("")
    setSiteError(null)
    return next
  }

  const addSiteOnEnter = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key !== "Enter") return
    event.preventDefault()
    withTypedSite()
  }

  const removeSite = (site: string): void => setDraft((previous) => ({ ...previous, trusted_sites: previous.trusted_sites.filter((item) => item !== site) }))

  const writeInstruction = (text: string): void => setDraft((previous) => ({ ...previous, instructions: { ...previous.instructions, [part]: text } }))

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (saving) return
    const sites = node === "internet" && siteDraft.trim() !== "" ? withTypedSite() : draft.trusted_sites
    if (sites === null) return
    const value = node === "internet" ? sites : draft[field]
    if (JSON.stringify(value) === JSON.stringify(saved[field])) {
      close()
      return
    }
    setSaving(true)
    setFailure(NO_FAILURE)
    try {
      queryClient.setQueryData(configurationKeys.systemSettings(), await updateSystemSettings("asistente-docente", { enabled: draft.enabled, [field]: value }))
      toast.success("Ajustes guardados")
      close()
    } catch (reason) {
      setFailure(settingsFailure(reason))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form noValidate onSubmit={(event) => void submit(event)}>
      <FieldGroup>
        {generalError ? <FeedbackAlert message={generalError} /> : null}

        {node === "asistente" ? (
          <Field orientation="horizontal" className="items-center">
            <Switch id="settings-teacher-assistant" checked={draft.enabled} onCheckedChange={(enabled) => setDraft((previous) => ({ ...previous, enabled }))} />
            <FieldLabel htmlFor="settings-teacher-assistant">Activar el asistente del docente</FieldLabel>
          </Field>
        ) : null}

        {node === "modelo" ? (
          <Field data-invalid={Boolean(fieldError)}>
            <Select value={draft.provider} onValueChange={(provider) => setDraft((previous) => ({ ...previous, provider: assistantProviderFrom(provider) }))}>
              <SelectTrigger id="settings-assistant-provider" aria-label="Modelo de IA" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {ASSISTANT_PROVIDERS.map((provider) => (
                    <SelectItem key={provider} value={provider} disabled={!providersReady.includes(provider)}>
                      {ASSISTANT_PROVIDER_NAMES[provider]}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            {providersWithoutKey.length > 0 ? <FieldDescription>Falta la clave en el servidor: {providersWithoutKey.join(" y ")}</FieldDescription> : null}
            {fieldError ? <FieldError errors={[fieldError]} /> : null}
          </Field>
        ) : null}

        {node === "instrucciones" ? (
          <>
            <Field>
              <FieldLabel htmlFor="settings-instruction-part">Parte</FieldLabel>
              <Select value={part} onValueChange={(next) => setPart(next as InstructionPart)}>
                <SelectTrigger id="settings-instruction-part" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {INSTRUCTION_PARTS.map(({ clave, nombre }, index) => (
                      <SelectItem key={clave} value={clave}>
                        {`${index + 1}. ${nombre}${draft.instructions[clave] === DEFAULT_INSTRUCTIONS[clave] ? "" : " (cambiada)"}`}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldDescription id="settings-instruction-help">{openPart.ayuda}</FieldDescription>
            </Field>
            <Field data-invalid={Boolean(fieldError)}>
              <Textarea
                key={part}
                id={`settings-instruction-${part}`}
                aria-label={openPart.nombre}
                aria-describedby="settings-instruction-help"
                value={draft.instructions[part]}
                onChange={(event) => writeInstruction(event.target.value)}
                maxLength={INSTRUCTION_MAX}
                spellCheck={false}
                className="field-sizing-fixed h-80 resize-none"
              />
              {fieldError ? <FieldError errors={[fieldError]} /> : null}
            </Field>
          </>
        ) : null}

        {node === "internet" ? (
          <Field data-invalid={Boolean(siteMessage)}>
            <FieldDescription id="settings-trusted-sites-help">{saved.provider === "gemini" ? "Con Gemini el asistente no busca en internet" : "Solo busca en estas páginas y sus subdominios"}</FieldDescription>
            {draft.trusted_sites.length === 0 ? (
              <p className="text-muted-foreground">Sin páginas, no busca en internet</p>
            ) : (
              <ul className="flex flex-col gap-1" aria-label="Páginas confiables">
                {draft.trusted_sites.map((site) => (
                  <li key={site} data-slot="trusted-site" className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate">{site}</span>
                    <Button type="button" variant="secondary" size="sm" aria-label={`Quitar ${site}`} onClick={() => removeSite(site)}>
                      <Trash2 data-icon="inline-start" aria-hidden="true" />
                      Quitar
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex gap-2">
              <Input
                ref={siteInput}
                id="settings-trusted-site"
                value={siteDraft}
                onChange={(event) => {
                  setSiteDraft(event.target.value)
                  setSiteError(null)
                }}
                onKeyDown={addSiteOnEnter}
                placeholder="Ej. scielo.org"
                autoComplete="off"
                className="min-w-0 flex-1"
                aria-label="Página confiable"
                aria-describedby="settings-trusted-sites-help"
              />
              <Button type="button" variant="secondary" onClick={() => withTypedSite()}>
                <Plus data-icon="inline-start" aria-hidden="true" />
                Agregar página
              </Button>
            </div>
            {siteMessage ? <FieldError errors={[siteMessage]} /> : null}
          </Field>
        ) : null}
      </FieldGroup>
      <FormDialogActions
        label="Guardar"
        icon={Save}
        close={close}
        processing={saving}
        secondary={
          node === "instrucciones" ? (
            <Button type="button" variant="secondary" disabled={draft.instructions[part] === DEFAULT_INSTRUCTIONS[part]} onClick={() => writeInstruction(DEFAULT_INSTRUCTIONS[part])}>
              <RotateCcw data-icon="inline-start" aria-hidden="true" />
              Restaurar el original
            </Button>
          ) : undefined
        }
      />
    </form>
  )
}
