"use client"

import { Info, Plus, RotateCcw, Save, Trash2 } from "lucide-react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent } from "react"
import { assistantInstructionsFrom, DEFAULT_INSTRUCTIONS, INSTRUCTION_MAX, INSTRUCTION_PARTS, type AssistantInstructions } from "@silabos/shared/lib/assistantInstructions"
import { DEFAULT_DOCUMENT_READER, DOCUMENT_READER_NAMES, DOCUMENT_READERS, documentReaderFrom, type DocumentReaderName } from "@silabos/shared/lib/documentReaders"
import { TRUSTED_SITES_MAX, TRUSTED_SITES_TOO_MANY, trustedSiteHost, trustedSitesFrom } from "@silabos/shared/schemas/operations"
import { ApiError } from "@/api/client"
import { updateSystemSettings, type SettingsSection, type SystemSettings } from "@/api/systemSettings"
import { ChoiceGroup } from "@/components/domain/ChoiceGroup"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { SETTINGS_THIRD_CARD, SETTINGS_WHOLE_ROW, SettingsAccordionSection } from "@/components/domain/SettingsAccordionSection"
import { Button } from "@/components/ui/button"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet, FieldTitle } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/lib/toast"
import { queryErrorMessage } from "@/lib/queryClient"
import { withoutFinalPeriod } from "@/lib/utils"
import { configurationKeys, systemSettingsQuery } from "@/queries/configuration"

type NotificationsForm = { emails: boolean; digest_time: string }
type TeacherAssistantForm = { enabled: boolean; trusted_sites: string[]; document_reader: DocumentReaderName; instructions: AssistantInstructions }
// The Koha catalogue is configured on the server (CATALOG_DRIVER, KOHA_BASE_URL); this screen no longer shows it.
type Forms = { notifications: NotificationsForm; teacherAssistant: TeacherAssistantForm }
type Snapshot = { notifications: string; teacherAssistant: string }

const EMPTY_SNAPSHOT: Snapshot = { notifications: "", teacherAssistant: "" }

const formsFrom = (value: SystemSettings): Forms => ({
  notifications: {
    emails: value.notifications.emails.value ?? true,
    digest_time: value.notifications.digest_time.value ?? "08:00",
  },
  teacherAssistant: {
    enabled: value.teacher_assistant.enabled.value === true,
    trusted_sites: trustedSitesFrom(value.teacher_assistant.trusted_sites?.value),
    document_reader: documentReaderFrom(value.teacher_assistant.document_reader?.value),
    instructions: assistantInstructionsFrom(value.teacher_assistant.instructions?.value),
  },
})

const snapshot = ({ notifications, teacherAssistant }: Forms): Snapshot => ({
  notifications: JSON.stringify(notifications),
  teacherAssistant: JSON.stringify(teacherAssistant),
})

const NOTIFICATIONS_DELAY_MS = 600

const INVALID_SITE = "Escriba una dirección válida (ejemplo: scielo.org)"
const REPEATED_SITE = "Esa página ya está en la lista"
const TOO_MANY_SITES = withoutFinalPeriod(TRUSTED_SITES_TOO_MANY)

export default function AdminSystemSettingsPage() {
  const queryClient = useQueryClient()
  const query = useQuery(systemSettingsQuery())
  const [settings, setSettings] = useState<SystemSettings | null>(null)
  const loadError = queryErrorMessage(query, "No se pudo cargar la configuración del sistema")
  const [saving, setSaving] = useState<SettingsSection | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [requestError, setRequestError] = useState<string | null>(null)
  const [notifications, setNotifications] = useState<NotificationsForm>({ emails: true, digest_time: "08:00" })
  const [teacherAssistant, setTeacherAssistant] = useState<TeacherAssistantForm>({ enabled: false, trusted_sites: [], document_reader: DEFAULT_DOCUMENT_READER, instructions: DEFAULT_INSTRUCTIONS })
  const [siteDraft, setSiteDraft] = useState("")
  const [siteError, setSiteError] = useState<string | null>(null)
  const siteInput = useRef<HTMLInputElement>(null)
  const [baseline, setBaseline] = useState<Snapshot>(EMPTY_SNAPSHOT)

  if (query.data && query.data !== settings) {
    const forms = formsFrom(query.data)
    setSettings(query.data)
    setNotifications(forms.notifications)
    setTeacherAssistant(forms.teacherAssistant)
    setBaseline(snapshot(forms))
  }

  const load = (): void => {
    void query.refetch()
  }

  const current = snapshot({ notifications, teacherAssistant })
  const dirty = {
    notificaciones: current.notifications !== baseline.notifications,
    "asistente-docente": current.teacherAssistant !== baseline.teacherAssistant,
  }

  const save = async (section: SettingsSection): Promise<void> => {
    setSaving(section)
    setErrors({})
    setRequestError(null)
    const body: Record<string, unknown> = section === "notificaciones" ? { ...notifications } : { ...teacherAssistant }
    try {
      queryClient.setQueryData(configurationKeys.systemSettings(), await updateSystemSettings(section, body))
      toast.success("Ajustes guardados")
    } catch (reason) {
      if (reason instanceof ApiError) {
        const failed: Record<string, string> = Object.fromEntries(Object.entries(reason.errors).map(([key, values]) => [key, values[0] ?? reason.message]))
        setErrors(failed)
        if (Object.keys(failed).length === 0) setRequestError(reason.message)
      } else {
        setRequestError("No se pudieron guardar los ajustes")
      }
    } finally {
      setSaving(null)
    }
  }

  const saveNotifications = useEffectEvent((): void => {
    void save("notificaciones")
  })
  const notificationsChanged = dirty.notificaciones
  const notificationsTime = notifications.digest_time
  useEffect(() => {
    if (!notificationsChanged || !/^\d{2}:\d{2}$/.test(notificationsTime)) return
    const timer = window.setTimeout(saveNotifications, NOTIFICATIONS_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [notificationsChanged, notificationsTime, current.notifications])

  const addSite = (): void => {
    const host = trustedSiteHost(siteDraft)
    const sites = teacherAssistant.trusted_sites
    const problem = host === null ? INVALID_SITE : sites.includes(host) ? REPEATED_SITE : sites.length >= TRUSTED_SITES_MAX ? TOO_MANY_SITES : null
    if (host === null || problem !== null) {
      setSiteError(problem)
      siteInput.current?.focus()
      return
    }
    setTeacherAssistant((previous) => ({ ...previous, trusted_sites: [...previous.trusted_sites, host] }))
    setSiteDraft("")
    setSiteError(null)
  }

  const addSiteOnEnter = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key !== "Enter") return
    event.preventDefault()
    addSite()
  }

  const removeSite = (site: string): void => {
    setTeacherAssistant((previous) => ({ ...previous, trusted_sites: previous.trusted_sites.filter((item) => item !== site) }))
  }

  const readersReady = settings?.teacher_assistant.document_reader?.available ?? []
  const readersWithoutKey = DOCUMENT_READERS.filter((reader) => !readersReady.includes(reader)).map((reader) => DOCUMENT_READER_NAMES[reader])

  const siteMessage = siteError ?? errors.trusted_sites

  const writeInstruction = (clave: keyof AssistantInstructions, text: string): void =>
    setTeacherAssistant((previous) => ({ ...previous, instructions: { ...previous.instructions, [clave]: text } }))

  const saveIcon = (section: SettingsSection) =>
    saving === section ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden="true" />

  return (
    <>
      {loadError ? (
        <div className={SETTINGS_WHOLE_ROW}>
          <LoadErrorState message={loadError} onRetry={load} />
        </div>
      ) : !settings ? (
        <LoadingSkeleton variant="settings" settingsSection="system" />
      ) : (
        <>
          {requestError ? (
            <div className={SETTINGS_WHOLE_ROW}>
              <FeedbackAlert message={requestError} />
            </div>
          ) : null}

            <SettingsAccordionSection
              value="notificaciones"
              data-tour="settings-notices"
              title="Notificaciones"
              className={SETTINGS_THIRD_CARD}
            >
              <Field orientation="horizontal" className="items-center">
                <Switch id="settings-emails" checked={notifications.emails} onCheckedChange={(emails) => setNotifications((previous) => ({ ...previous, emails }))} />
                <FieldLabel htmlFor="settings-emails">
                  Enviar el resumen diario por correo
                </FieldLabel>
              </Field>
              <Field data-invalid={Boolean(errors.digest_time)}>
                <FieldLabel htmlFor="settings-digest-time" required>
                  Hora del resumen
                </FieldLabel>
                <Input
                  id="settings-digest-time"
                  value={notifications.digest_time}
                  onChange={(event) => setNotifications((previous) => ({ ...previous, digest_time: event.target.value }))}
                  type="time"
                  className="w-32"
                  aria-required="true"
                />
                {errors.digest_time ? <FieldError errors={[errors.digest_time]} /> : null}
              </Field>
            </SettingsAccordionSection>

            <SettingsAccordionSection
              value="asistente-docente"
              data-tour="settings-teacher-ai"
              title="Asistente del docente"
              className={SETTINGS_WHOLE_ROW}
            >
              <Field orientation="horizontal" className="items-center">
                <Switch
                  id="settings-teacher-assistant"
                  checked={teacherAssistant.enabled}
                  onCheckedChange={(enabled) => setTeacherAssistant((previous) => ({ ...previous, enabled }))}
                />
                <FieldContent>
                  <FieldLabel htmlFor="settings-teacher-assistant">
                    Activar el asistente del docente
                  </FieldLabel>
                </FieldContent>
              </Field>
              <Separator />
              <div className="grid min-w-0 gap-6 @3xl:grid-cols-2 @3xl:gap-8">
                <Field data-invalid={Boolean(errors.document_reader)}>
                  <FieldTitle className="font-heading">Quién lee los documentos de apoyo</FieldTitle>
                  <FieldDescription>La IA que lee completos los documentos de la carrera para responder al docente</FieldDescription>
                  <ChoiceGroup
                    label="Quién lee los documentos de apoyo"
                    value={teacherAssistant.document_reader}
                    options={DOCUMENT_READERS.map((reader) => ({ value: reader, label: DOCUMENT_READER_NAMES[reader], disabled: !readersReady.includes(reader) }))}
                    onValueChange={(reader) => setTeacherAssistant((previous) => ({ ...previous, document_reader: documentReaderFrom(reader) }))}
                  />
                  {readersWithoutKey.length > 0 ? <p className="text-muted-foreground">Falta la clave en el servidor: {readersWithoutKey.join(" y ")}</p> : null}
                  {errors.document_reader ? <FieldError errors={[errors.document_reader]} /> : null}
                </Field>
                <Separator className="@3xl:hidden" />
                <Field data-invalid={Boolean(siteMessage)}>
                  <FieldLabel htmlFor="settings-trusted-site" className="font-heading">
                    Páginas confiables
                  </FieldLabel>
                  <FieldDescription id="settings-trusted-sites-help">Solo busca en estas páginas y sus subdominios</FieldDescription>
                  {teacherAssistant.trusted_sites.length === 0 ? (
                    <p className="text-muted-foreground">Sin páginas, no busca en internet</p>
                  ) : (
                    <ul className="flex flex-col gap-1" aria-label="Páginas confiables">
                      {teacherAssistant.trusted_sites.map((site) => (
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
                  <div className="flex flex-wrap gap-2">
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
                      className="w-72 max-w-full"
                      aria-describedby="settings-trusted-sites-help"
                    />
                    <Button type="button" variant="outline" onClick={addSite}>
                      <Plus data-icon="inline-start" aria-hidden="true" />
                      Agregar página
                    </Button>
                  </div>
                  {siteMessage ? <FieldError errors={[siteMessage]} /> : null}
                </Field>
              </div>
              <Separator />
              <FieldSet className="gap-4">
                <FieldLegend variant="label" className="mb-3 font-heading">
                  Instrucciones del asistente
                </FieldLegend>
                <FieldDescription>Lo que la IA sigue al responder, en este orden. Escriba solo el contenido de cada parte; una parte vacía no se envía</FieldDescription>
                <div className="grid min-w-0 gap-6 @3xl:grid-cols-2 @3xl:gap-x-8">
                  {INSTRUCTION_PARTS.map(({ clave, nombre, ayuda }, index) => (
                    <Field key={clave} data-slot="instruction-part" className="@3xl:last:odd:col-span-full">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-medium text-muted-foreground" aria-hidden="true">
                            {index + 1}
                          </span>
                          <FieldLabel htmlFor={`settings-instruction-${clave}`}>{nombre}</FieldLabel>
                          <IconTooltip label={ayuda}>
                            <button type="button" aria-label={ayuda} data-instruction-hint className="inline-flex size-5 items-center justify-center rounded-full text-muted-foreground outline-hidden hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                              <Info className="size-4" aria-hidden="true" />
                            </button>
                          </IconTooltip>
                        </div>
                        <IconTooltip label="Restaurar el original">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-sm"
                            aria-label={`Restaurar el original de «${nombre}»`}
                            disabled={teacherAssistant.instructions[clave] === DEFAULT_INSTRUCTIONS[clave]}
                            onClick={() => writeInstruction(clave, DEFAULT_INSTRUCTIONS[clave])}
                          >
                            <RotateCcw aria-hidden="true" />
                          </Button>
                        </IconTooltip>
                      </div>
                      <Textarea
                        id={`settings-instruction-${clave}`}
                        value={teacherAssistant.instructions[clave]}
                        onChange={(event) => writeInstruction(clave, event.target.value)}
                        maxLength={INSTRUCTION_MAX}
                        spellCheck={false}
                        className="max-h-80"
                      />
                    </Field>
                  ))}
                </div>
                {errors.instructions ? <FieldError errors={[errors.instructions]} /> : null}
              </FieldSet>
              <div>
                <Button type="button" disabled={saving !== null || !dirty["asistente-docente"]} onClick={() => void save("asistente-docente")}>
                  {saveIcon("asistente-docente")}
                  Guardar
                </Button>
              </div>
            </SettingsAccordionSection>
        </>
      )}
    </>
  )
}
