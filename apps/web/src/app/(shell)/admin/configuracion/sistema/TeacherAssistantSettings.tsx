"use client"

import { Plus, RotateCcw, Save, Trash2 } from "lucide-react"
import { useRef, useState, type KeyboardEvent } from "react"
import { DEFAULT_INSTRUCTIONS, INSTRUCTION_MAX, INSTRUCTION_PARTS, type AssistantInstructions, type InstructionPart } from "@silabos/shared/lib/assistantInstructions"
import { ASSISTANT_PROVIDER_NAMES, ASSISTANT_PROVIDERS, assistantProviderFrom, type AssistantProvider } from "@silabos/shared/lib/assistantProviders"
import { TRUSTED_SITES_MAX, TRUSTED_SITES_TOO_MANY, trustedSiteHost } from "@silabos/shared/schemas/operations"
import { AssistantFlow, FLOW_ICONS } from "@/components/domain/settings/AssistantFlow"
import type { FlowNodeContent, FlowNodeId, SettingsNode } from "@/components/domain/settings/assistantFlowLayout"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { withoutFinalPeriod } from "@/lib/utils"

export type TeacherAssistantForm = { enabled: boolean; trusted_sites: string[]; provider: AssistantProvider; instructions: AssistantInstructions }

const INVALID_SITE = "Escriba una dirección válida (ejemplo: scielo.org)"
const REPEATED_SITE = "Esa página ya está en la lista"
const TOO_MANY_SITES = withoutFinalPeriod(TRUSTED_SITES_TOO_MANY)

const PANEL_TITLES: Record<SettingsNode, string> = {
  asistente: "Asistente",
  modelo: "Modelo de IA",
  instrucciones: "Instrucciones del asistente",
  internet: "Páginas confiables",
}

const NODE_OF_ERROR: Record<string, SettingsNode> = { enabled: "asistente", provider: "modelo", instructions: "instrucciones", trusted_sites: "internet" }

const counted = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`

const contentOf = ({ enabled, provider, trusted_sites, instructions }: TeacherAssistantForm): Record<FlowNodeId, FlowNodeContent> => {
  const changed = INSTRUCTION_PARTS.filter(({ clave }) => instructions[clave] !== DEFAULT_INSTRUCTIONS[clave]).length
  const offline = provider === "gemini" || trusted_sites.length === 0

  return {
    pregunta: { title: "Pregunta", detail: "Del docente" },
    asistente: { title: "Asistente", detail: enabled ? "Activado" : "Apagado", muted: !enabled },
    respuesta: { title: "Respuesta", detail: "Al docente" },
    modelo: { title: "Modelo de IA", detail: ASSISTANT_PROVIDER_NAMES[provider] },
    instrucciones: { title: "Instrucciones", detail: changed === 0 ? "Originales" : counted(changed, "parte cambiada", "partes cambiadas") },
    fuentes: { title: "Fuentes", detail: "Lo que consulta" },
    silabo: { title: "Sílabo", detail: "Lo ya escrito" },
    malla: { title: "Malla", detail: "Ciclos y requisitos" },
    documentos: { title: "Documentos", detail: "De la carrera" },
    internet: { title: "Internet", detail: provider === "gemini" ? "No con Gemini" : trusted_sites.length === 0 ? "Sin páginas" : counted(trusted_sites.length, "página", "páginas"), muted: offline },
  }
}

type TeacherAssistantSettingsProps = {
  value: TeacherAssistantForm
  onChange: (change: (previous: TeacherAssistantForm) => TeacherAssistantForm) => void
  providersReady: readonly AssistantProvider[]
  errors: Record<string, string>
  saving: boolean
  saveDisabled: boolean
  onSave: () => void
}

export function TeacherAssistantSettings({ value, onChange, providersReady, errors, saving, saveDisabled, onSave }: TeacherAssistantSettingsProps) {
  const [node, setNode] = useState<SettingsNode>("asistente")
  const [part, setPart] = useState<InstructionPart>("rol")
  const [siteDraft, setSiteDraft] = useState("")
  const [siteError, setSiteError] = useState<string | null>(null)
  const siteInput = useRef<HTMLInputElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  const [seenErrors, setSeenErrors] = useState(errors)
  if (seenErrors !== errors) {
    setSeenErrors(errors)
    const failed = Object.keys(errors).map((key) => NODE_OF_ERROR[key]).find(Boolean)
    if (failed) setNode(failed)
  }

  const openNode = (next: SettingsNode): void => {
    setNode(next)
    const element = panel.current
    const flow = element?.previousElementSibling
    if (element && flow && element.getBoundingClientRect().top >= flow.getBoundingClientRect().bottom) element.scrollIntoView?.({ block: "nearest" })
  }

  const addSite = (): void => {
    const host = trustedSiteHost(siteDraft)
    const sites = value.trusted_sites
    const problem = host === null ? INVALID_SITE : sites.includes(host) ? REPEATED_SITE : sites.length >= TRUSTED_SITES_MAX ? TOO_MANY_SITES : null
    if (host === null || problem !== null) {
      setSiteError(problem)
      siteInput.current?.focus()
      return
    }
    onChange((previous) => ({ ...previous, trusted_sites: [...previous.trusted_sites, host] }))
    setSiteDraft("")
    setSiteError(null)
  }

  const addSiteOnEnter = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key !== "Enter") return
    event.preventDefault()
    addSite()
  }

  const removeSite = (site: string): void => onChange((previous) => ({ ...previous, trusted_sites: previous.trusted_sites.filter((item) => item !== site) }))

  const writeInstruction = (text: string): void => onChange((previous) => ({ ...previous, instructions: { ...previous.instructions, [part]: text } }))

  const providersWithoutKey = ASSISTANT_PROVIDERS.filter((provider) => !providersReady.includes(provider)).map((provider) => ASSISTANT_PROVIDER_NAMES[provider])
  const siteMessage = siteError ?? errors.trusted_sites
  const openPart = INSTRUCTION_PARTS.find(({ clave }) => clave === part)!
  const PanelIcon = FLOW_ICONS[node]

  return (
    <div className="@container min-w-0">
      <div className="grid min-w-0 items-start gap-4 @min-[61rem]:grid-cols-[minmax(40rem,1fr)_minmax(20rem,25rem)]">
        <AssistantFlow enabled={value.enabled} selected={node} content={contentOf(value)} onOpen={openNode} />
        <div ref={panel} role="group" aria-labelledby="settings-assistant-panel" data-assistant-panel={node} className="flex min-w-0 scroll-my-4 flex-col gap-5 rounded-xl border p-4">
          <h3 id="settings-assistant-panel" className="flex items-center gap-2 text-base font-semibold">
            <PanelIcon className="size-5 shrink-0 text-primary" aria-hidden="true" />
            {PANEL_TITLES[node]}
          </h3>

          {node === "asistente" ? (
            <Field orientation="horizontal" className="items-center">
              <Switch id="settings-teacher-assistant" checked={value.enabled} onCheckedChange={(enabled) => onChange((previous) => ({ ...previous, enabled }))} />
              <FieldLabel htmlFor="settings-teacher-assistant">Activar el asistente del docente</FieldLabel>
            </Field>
          ) : null}

          {node === "modelo" ? (
            <Field data-invalid={Boolean(errors.provider)}>
              <Select value={value.provider} onValueChange={(provider) => onChange((previous) => ({ ...previous, provider: assistantProviderFrom(provider) }))}>
                <SelectTrigger id="settings-assistant-provider" aria-labelledby="settings-assistant-panel" className="w-full">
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
              {errors.provider ? <FieldError errors={[errors.provider]} /> : null}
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
                          {`${index + 1}. ${nombre}${value.instructions[clave] === DEFAULT_INSTRUCTIONS[clave] ? "" : " (cambiada)"}`}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              <Field data-invalid={Boolean(errors.instructions)}>
                <FieldLabel htmlFor={`settings-instruction-${part}`}>{openPart.nombre}</FieldLabel>
                <FieldDescription>{openPart.ayuda}</FieldDescription>
                <Textarea
                  key={part}
                  id={`settings-instruction-${part}`}
                  value={value.instructions[part]}
                  onChange={(event) => writeInstruction(event.target.value)}
                  maxLength={INSTRUCTION_MAX}
                  spellCheck={false}
                  className="field-sizing-fixed h-72 resize-y"
                />
                {errors.instructions ? <FieldError errors={[errors.instructions]} /> : null}
                <Button type="button" variant="secondary" size="sm" className="self-start" disabled={value.instructions[part] === DEFAULT_INSTRUCTIONS[part]} onClick={() => writeInstruction(DEFAULT_INSTRUCTIONS[part])}>
                  <RotateCcw data-icon="inline-start" aria-hidden="true" />
                  Restaurar el original
                </Button>
              </Field>
            </>
          ) : null}

          {node === "internet" ? (
            <Field data-invalid={Boolean(siteMessage)}>
              <FieldDescription id="settings-trusted-sites-help">{value.provider === "gemini" ? "Con Gemini el asistente no busca en internet" : "Solo busca en estas páginas y sus subdominios"}</FieldDescription>
              {value.trusted_sites.length === 0 ? (
                <p className="text-muted-foreground">Sin páginas, no busca en internet</p>
              ) : (
                <ul className="flex flex-col gap-1" aria-label="Páginas confiables">
                  {value.trusted_sites.map((site) => (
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
                  aria-labelledby="settings-assistant-panel"
                  aria-describedby="settings-trusted-sites-help"
                />
                <Button type="button" variant="secondary" onClick={addSite}>
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  Agregar página
                </Button>
              </div>
              {siteMessage ? <FieldError errors={[siteMessage]} /> : null}
            </Field>
          ) : null}

          <div>
            <Button type="button" disabled={saveDisabled} onClick={onSave}>
              {saving ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden="true" />}
              Guardar
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
