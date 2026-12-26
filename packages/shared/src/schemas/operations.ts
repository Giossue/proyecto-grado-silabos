import { z } from "zod"
import { is, nullableField, requiredField, sometimesField } from "./fields"
import { phpLooseEquals } from "./php"
import { instructionFailures } from "../lib/assistantInstructions"
import { ASSISTANT_PROVIDERS, assistantModelIds, assistantReasoningLevels } from "../lib/assistantProviders"

export const SCREEN_PATTERN = /^\/[a-z0-9/:_-]*$/

export const screenHelpSchema = z.object({ screen: requiredField("pantalla", [is.string(), is.max(160), is.matches(SCREEN_PATTERN)]) })

const DIGEST_TIME = /^([01]\d|2[0-3]):[0-5]\d\n?$/

export const PASSWORD_SECTIONS = ["biblioteca"]
export const WRONG_PASSWORD = "La contraseña actual no es correcta."

const driverIs = (driver: unknown, expected: string): boolean => (typeof driver === "string" || typeof driver === "number" ? phpLooseEquals(driver, expected) : false)

const currentPassword = (passwordMatches: boolean) =>
  requiredField("contraseña actual", [is.string(), is.satisfying(() => passwordMatches, WRONG_PASSWORD)], { requiredMessage: "Escriba su contraseña actual para guardar." })

export const notificationSettingsSchema = z.object({
  emails: requiredField("emails", [is.boolean()]),
  digest_time: requiredField("digest time", [is.string(), is.matches(DIGEST_TIME, "La hora debe tener el formato HH:MM.")]),
})

export const TRUSTED_SITES_MAX = 30
export const TRUSTED_SITES_TOO_MANY = `Puede guardar hasta ${TRUSTED_SITES_MAX} páginas.`
export const trustedSiteInvalid = (position: number): string => `La página ${position} no es una dirección válida (ejemplo: scielo.org).`

const HOST_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
const TOP_LEVEL_LABEL = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/
const WITH_SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i

export function trustedSiteHost(entry: unknown): string | null {
  if (typeof entry !== "string") return null
  const text = entry.trim()
  if (text === "" || /\s/.test(text)) return null
  let host: string
  try {
    host = new URL(WITH_SCHEME.test(text) ? text : `https://${text}`).hostname
  } catch {
    return null
  }
  host = host.replace(/\.$/, "").replace(/^www\./, "")
  const labels = host.split(".")
  const top = labels.at(-1) ?? ""
  if (labels.length < 2 || host.length > 253 || top === "localhost") return null
  return labels.every((label) => HOST_LABEL.test(label)) && TOP_LEVEL_LABEL.test(top) ? host : null
}

const listValues = (value: unknown): unknown[] => (Array.isArray(value) ? value : typeof value === "object" && value !== null ? Object.values(value) : [])

export function trustedSitesFrom(value: unknown): string[] {
  const hosts = listValues(value)
    .map((entry) => trustedSiteHost(entry))
    .filter((host): host is string => host !== null)
  return [...new Set(hosts)].slice(0, TRUSTED_SITES_MAX)
}

function trustedSitesFailures(value: unknown): string[] {
  const hosts = listValues(value).map((entry) => trustedSiteHost(entry))
  const failures = hosts.flatMap((host, index) => (host === null ? [trustedSiteInvalid(index + 1)] : []))
  if (new Set(hosts.filter((host) => host !== null)).size > TRUSTED_SITES_MAX) failures.push(TRUSTED_SITES_TOO_MANY)
  return failures
}

function teacherAssistantSettingsSchema({ provider, model }: { provider?: unknown; model?: unknown }) {
  return z.object({
    enabled: requiredField("asistente del docente", [is.boolean()]),
    trusted_sites: sometimesField("páginas confiables", [is.array(), is.refined((value) => trustedSitesFailures(value))]),
    provider: sometimesField("IA", [is.oneOf([...ASSISTANT_PROVIDERS])]),
    model: sometimesField("modelo", [is.oneOf(assistantModelIds(provider))]),
    reasoning: sometimesField("razonamiento", [is.oneOf(assistantReasoningLevels(model))]),
    instructions: sometimesField("instrucciones", [is.refined((value) => instructionFailures(value))]),
  })
}

function catalogAddressFailures(value: unknown): string[] {
  if (typeof value !== "string" || !URL.canParse(value)) return []
  const { username, password, search, hash } = new URL(value)
  return username || password || search || hash ? ["Escriba solo la dirección del catálogo, sin usuario, «?» ni «#»."] : []
}

export function librarySettingsSchema({ driver, passwordMatches }: { driver: unknown; passwordMatches: boolean }) {
  return z.object({
    current_password: currentPassword(passwordMatches),
    driver: requiredField("driver", [is.oneOf(["disabled", "koha"])]),
    base_url: nullableField("base url", [is.string(), is.max(255), is.url(["http", "https"]), is.refined((value) => catalogAddressFailures(value))], {
      required: driverIs(driver, "koha"),
      requiredMessage: "Escriba la dirección del catálogo Koha.",
    }),
  })
}

export function systemSettingsSchema(section: string, input: { driver?: unknown; provider?: unknown; model?: unknown }, passwordMatches: boolean) {
  if (section === "notificaciones") return notificationSettingsSchema
  if (section === "asistente-docente") return teacherAssistantSettingsSchema(input)
  return librarySettingsSchema({ driver: input.driver, passwordMatches })
}
