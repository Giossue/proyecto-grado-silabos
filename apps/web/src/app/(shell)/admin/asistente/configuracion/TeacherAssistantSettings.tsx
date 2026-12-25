"use client"

import { Save, Undo2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { DOCUMENT_PARTS, INSTRUCTION_PARTS, type AssistantInstructions, type InstructionPart } from "@silabos/shared/lib/assistantInstructions"
import { ASSISTANT_PROVIDER_NAMES, assistantModelFrom, DEEPSEEK_READER, type AssistantChoice, type AssistantProvider } from "@silabos/shared/lib/assistantProviders"
import { updateSystemSettings } from "@/api/systemSettings"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { UnsavedChangesDialog } from "@/components/domain/UnsavedChangesDialog"
import { useLeaveGuard } from "@/components/domain/syllabus/useLeaveGuard"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Field, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { useDiscardConfirmation } from "@/composables/useDiscardConfirmation"
import { NO_FAILURE, settingsFailure } from "@/lib/settingsFailure"
import { toast } from "@/lib/toast"
import { configurationKeys } from "@/queries/configuration"
import { AssistantModelFields } from "./AssistantModelFields"
import { InstructionParts } from "./InstructionParts"
import { siteToAdd, TrustedSites } from "./TrustedSites"

export type TeacherAssistantForm = AssistantChoice & { enabled: boolean; trusted_sites: string[]; instructions: AssistantInstructions }

const SHOWN_IN_PLACE = ["provider", "model", "reasoning", "trusted_sites", "instructions"]

const same = (left: unknown, right: unknown): boolean => JSON.stringify(left) === JSON.stringify(right)

/** Lo que cambió, junto con `enabled`, que el servidor pide siempre. La IA, su modelo y su razonamiento van juntos porque dependen uno del otro. */
function payloadOf(next: TeacherAssistantForm, saved: TeacherAssistantForm): Record<string, unknown> {
  const { enabled, provider, model, reasoning, trusted_sites, instructions } = next
  const choice = { provider, model, reasoning }
  return {
    enabled,
    ...(same(choice, { provider: saved.provider, model: saved.model, reasoning: saved.reasoning }) ? {} : choice),
    ...(same(trusted_sites, saved.trusted_sites) ? {} : { trusted_sites }),
    ...(same(instructions, saved.instructions) ? {} : { instructions }),
  }
}

function SettingsRow({ title, description, "data-tour": tour, children }: { title: string; description: string; "data-tour"?: string; children: ReactNode }) {
  return (
    <section data-tour={tour} data-settings-row={title} aria-label={title} className="grid gap-4 p-(--card-spacing) lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-10 lg:py-6">
      <header className="flex flex-col gap-1">
        <h2 className="font-heading text-base font-medium">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </header>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

type TeacherAssistantSettingsProps = { saved: TeacherAssistantForm; providersReady: readonly AssistantProvider[] }

export function TeacherAssistantSettings({ saved, providersReady }: TeacherAssistantSettingsProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [edits, setEdits] = useState<Partial<TeacherAssistantForm>>({})
  const [site, setSite] = useState("")
  const [siteProblem, setSiteProblem] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState(NO_FAILURE)
  const siteInput = useRef<HTMLInputElement>(null)
  const draft = { ...saved, ...edits }
  const dirty = site.trim() !== "" || !same(draft, saved)
  const { open: leaving, ask: askToLeave, decide: decideLeaving } = useDiscardConfirmation()

  useLeaveGuard({ needed: () => dirty, confirm: askToLeave, navigate: (href) => router.push(href) })
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent): void => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])

  const change = (next: Partial<TeacherAssistantForm>): void => setEdits((current) => ({ ...current, ...next }))
  const write = (part: InstructionPart, text: string): void => setEdits((current) => ({ ...current, instructions: { ...(current.instructions ?? saved.instructions), [part]: text } }))

  const addSite = (): string[] | null => {
    const found = siteToAdd(site, draft.trusted_sites)
    if ("problem" in found) {
      setSiteProblem(found.problem)
      siteInput.current?.focus()
      return null
    }
    const trusted_sites = [...draft.trusted_sites, found.host]
    change({ trusted_sites })
    setSite("")
    setSiteProblem(null)
    return trusted_sites
  }

  const discard = (): void => {
    setEdits({})
    setSite("")
    setSiteProblem(null)
    setFailure(NO_FAILURE)
  }

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (saving || !dirty) return
    const trusted_sites = site.trim() === "" ? draft.trusted_sites : addSite()
    if (trusted_sites === null) return
    const sent: TeacherAssistantForm = { ...draft, trusted_sites }
    setSaving(true)
    setFailure(NO_FAILURE)
    try {
      queryClient.setQueryData(configurationKeys.systemSettings(), await updateSystemSettings("asistente-docente", payloadOf(sent, saved)))
      setEdits((current) => Object.fromEntries(Object.entries(current).filter(([key, value]) => !same(value, sent[key as keyof TeacherAssistantForm]))))
      toast.success("Ajustes guardados")
    } catch (reason) {
      setFailure(settingsFailure(reason))
    } finally {
      setSaving(false)
    }
  }

  const generalError = failure.message ?? Object.entries(failure.fields).find(([key]) => !SHOWN_IN_PLACE.includes(key))?.[1] ?? null
  const instructionError = failure.fields.instructions ?? null
  const inDocuments = instructionError !== null && DOCUMENT_PARTS.some(({ nombre }) => instructionError.includes(nombre))
  const reader = `${ASSISTANT_PROVIDER_NAMES[draft.provider]} ${assistantModelFrom(draft.provider, draft.provider === "deepseek" ? DEEPSEEK_READER : draft.model).name}`

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
      <Card data-tour="assistant-settings" className="gap-0 divide-y py-0">
        <SettingsRow title="Asistente del docente" description="Responde preguntas y sugiere textos a partir del sílabo, la malla y los documentos de apoyo">
          <Field orientation="horizontal" className="items-center">
            <Switch id="settings-teacher-assistant" checked={draft.enabled} onCheckedChange={(enabled) => change({ enabled })} />
            <FieldLabel htmlFor="settings-teacher-assistant">Activar el asistente del docente</FieldLabel>
          </Field>
        </SettingsRow>
        <SettingsRow title="Modelo de IA" description="IA que responde en el chat y procesa los documentos de apoyo">
          <div className="grid items-start gap-4 md:grid-cols-3 [&_[data-slot=field-description]]:text-sm">
            <AssistantModelFields value={draft} providersReady={providersReady} errors={failure.fields} onChange={change} />
          </div>
        </SettingsRow>
        <SettingsRow title="Páginas confiables" description={draft.provider === "gemini" ? "Con Gemini el asistente no busca en internet" : "Solo busca en estas páginas y sus subdominios"}>
          <TrustedSites
            ref={siteInput}
            sites={draft.trusted_sites}
            text={site}
            error={siteProblem ?? failure.fields.trusted_sites ?? null}
            onAdd={addSite}
            onRemove={(removed) => change({ trusted_sites: draft.trusted_sites.filter((item) => item !== removed) })}
            onType={(text) => {
              setSite(text)
              setSiteProblem(null)
            }}
          />
        </SettingsRow>
        <SettingsRow title="Instrucciones" description="Criterios con los que responde al docente" data-tour="assistant-instructions">
          <InstructionParts parts={INSTRUCTION_PARTS} instructions={draft.instructions} error={inDocuments ? null : instructionError} onChange={write} />
        </SettingsRow>
        <SettingsRow title="Lectura de documentos" description={`Información que ${reader} extrae de cada documento de apoyo al subirlo`} data-tour="assistant-documents">
          <InstructionParts parts={DOCUMENT_PARTS} instructions={draft.instructions} error={inDocuments ? instructionError : null} onChange={write} />
        </SettingsRow>
      </Card>
      {dirty ? (
        <div data-save-bar className="sticky bottom-4 z-10 mx-auto flex max-w-full flex-col gap-3 rounded-xl border bg-card p-3 shadow-menu max-sm:w-full sm:pl-5">
          {generalError ? <FeedbackAlert message={generalError} /> : null}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <p className="font-medium" role="status">
              Hay cambios sin guardar
            </p>
            <div className="flex gap-2 max-sm:w-full max-sm:*:flex-1 max-sm:[&_svg]:hidden">
              <Button type="button" variant="outline" disabled={saving} onClick={discard}>
                <Undo2 data-icon="inline-start" aria-hidden="true" />
                Descartar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden="true" />}
                {saving ? "Guardando…" : "Guardar cambios"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
      <UnsavedChangesDialog
        open={leaving}
        title="Hay cambios sin guardar"
        description="Los ajustes del asistente no se guardaron. Si sale, los perderá"
        discardLabel="Salir y descartar cambios"
        onContinue={() => decideLeaving(false)}
        onDiscard={() => decideLeaving(true)}
        onOpenChange={(open) => {
          if (!open) decideLeaving(false)
        }}
      />
    </form>
  )
}
