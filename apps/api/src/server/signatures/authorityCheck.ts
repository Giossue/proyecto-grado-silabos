import { readFile } from "node:fs/promises"
import type { IncomingMessage } from "node:http"
import { get } from "node:https"
import type { Db } from "../../prisma/db"
import type { PrismaService } from "../../prisma/prisma.service"
import { notificationScope, recipientsOn } from "../notifications/queries"
import { storeInternalNotifications } from "../notifications/store"
import { AUTHORITIES_CHANGED } from "../operations/notificationDestination"
import { withAfterCommit } from "../queue/dispatch"
import { systemNow } from "../shared/clock"
import { authoritiesIn, differenceBetween, differenceKey, entitiesOf, officialAuthorities, type AuthorityCertificate, type AuthorityDifference, type AuthorityEntity } from "./authorityList"
import { ECUADOR_AUTHORITIES, signatureSettings } from "./cmsVerifier"

const OFFICIAL_ARCHIVE = "https://minka.gob.ec/api/v4/projects/400/repository/archive.zip?sha=master"
const STORED = "signature.authorities_check"
// La fuente arma el archivo en cada pedido: se midieron de 8 a 33 s (2027-01-01).
const TIMEOUT_MS = 120_000
const MAX_BYTES = 20 * 1024 * 1024
const EVERY_SECONDS = 7 * 86_400
const RETRY_SECONDS = 86_400

/** `attemptedAt` es el último intento y `checkedAt` el último que funcionó; se guarda la lista oficial, no la diferencia, para que siga valiendo si la nuestra se actualiza. */
export type StoredCheck = { attemptedAt: number; checkedAt: number | null; official: AuthorityCertificate[] }

export type AuthorityCheckDeps = {
  now: () => number
  own: () => Promise<AuthorityCertificate[]>
  download: () => Promise<Uint8Array>
  stored: () => Promise<StoredCheck | null>
  save: (check: StoredCheck) => Promise<void>
  notify: (key: string, message: string) => Promise<void>
}

export type AuthorityOverview = {
  entities: (Omit<AuthorityEntity, "valid_to"> & { valid_to: string })[]
  checked_at: string | null
  failed_at: string | null
  missing: { entity: string; name: string }[]
  withdrawn: { entity: string; name: string }[]
}

const isoOf = (seconds: number): string => new Date(seconds * 1000).toISOString()

const amount = (count: number): string => (count === 1 ? "1 certificado" : `${count} certificados`)

export function differenceMessage({ missing, withdrawn }: AuthorityDifference): string {
  const parts = [
    ...(missing.length > 0 ? [`${missing.length === 1 ? "falta" : "faltan"} ${amount(missing.length)}`] : []),
    ...(withdrawn.length > 0 ? [`${withdrawn.length === 1 ? "sobra" : "sobran"} ${amount(withdrawn.length)}`] : []),
  ]
  return `La lista de entidades de firma ya no coincide con la oficial: ${parts.join(" y ")}.`
}

export async function authorityOverview(deps: Pick<AuthorityCheckDeps, "now" | "own" | "stored">): Promise<AuthorityOverview> {
  const [own, check] = await Promise.all([deps.own(), deps.stored()])
  const now = deps.now()
  const { missing, withdrawn } = check === null || check.checkedAt === null ? { missing: [], withdrawn: [] } : differenceBetween(own, check.official, now)
  const shown = ({ entity, name }: AuthorityCertificate) => ({ entity, name })
  return {
    entities: entitiesOf(own, now).map((entity) => ({ ...entity, valid_to: isoOf(entity.valid_to) })),
    checked_at: check === null || check.checkedAt === null ? null : isoOf(check.checkedAt),
    failed_at: check !== null && check.attemptedAt !== check.checkedAt ? isoOf(check.attemptedAt) : null,
    missing: missing.map(shown),
    withdrawn: withdrawn.map(shown),
  }
}

/** Compara con la fuente oficial y avisa; nunca cambia la lista con la que se aceptan las firmas. */
export async function checkAuthorities(deps: AuthorityCheckDeps): Promise<boolean> {
  const attemptedAt = deps.now()
  let official: AuthorityCertificate[]
  try {
    official = await officialAuthorities(await deps.download())
  } catch (error) {
    console.warn(JSON.stringify({ message: "signature-authorities-check-failed", error: error instanceof Error ? error.message : "desconocido" }))
    const previous = await deps.stored()
    await deps.save({ attemptedAt, checkedAt: previous?.checkedAt ?? null, official: previous?.official ?? [] })
    return false
  }
  await deps.save({ attemptedAt, checkedAt: attemptedAt, official })
  const difference = differenceBetween(await deps.own(), official, attemptedAt)
  if (difference.missing.length + difference.withdrawn.length > 0) await deps.notify(differenceKey(difference), differenceMessage(difference))
  return true
}

export function checkIsDue(check: StoredCheck | null, now: number): boolean {
  if (check === null) return true
  return now - check.attemptedAt >= (check.attemptedAt === check.checkedAt ? EVERY_SECONDS : RETRY_SECONDS)
}

export async function checkAuthoritiesWhenDue(deps: AuthorityCheckDeps): Promise<void> {
  if (checkIsDue(await deps.stored(), deps.now())) await checkAuthorities(deps)
}

export function automaticCheckEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return (env.APP_ENV ?? "production") === "production" && env.SIGNATURE_AUTHORITIES_CHECK?.trim().toLowerCase() !== "off"
}

/** Con `fetch` la fuente responde 406: sus cabeceras son las de una página que enlaza el archivo. */
async function downloadOfficial(): Promise<Uint8Array> {
  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    get(OFFICIAL_ARCHIVE, { signal: AbortSignal.timeout(TIMEOUT_MS) }, resolve).on("error", reject)
  })
  if (response.statusCode !== 200) {
    response.destroy()
    throw new Error(`La fuente oficial respondió ${response.statusCode}.`)
  }
  const parts: Uint8Array[] = []
  let size = 0
  for await (const part of response as AsyncIterable<Uint8Array>) {
    size += part.byteLength
    if (size > MAX_BYTES) throw new Error("La fuente oficial entregó un archivo demasiado grande.")
    parts.push(part)
  }
  return Buffer.concat(parts)
}

async function storedCheckOn(db: Db): Promise<StoredCheck | null> {
  const [row] = await db.$queryRaw<{ value: StoredCheck }[]>`select valor_ajuste as value from ajustes_sistema where clave_ajuste = ${STORED}`
  return row?.value ?? null
}

export function authorityCheckDepsOn(prisma: PrismaService): AuthorityCheckDeps {
  return {
    now: systemNow,
    own: async () => authoritiesIn(await readFile(signatureSettings().trustedBundle ?? ECUADOR_AUTHORITIES, "latin1")),
    download: downloadOfficial,
    stored: () => storedCheckOn(prisma),
    save: async (check) => {
      await prisma.$executeRaw`insert into ajustes_sistema (clave_ajuste, valor_ajuste, modificado_en) values (${STORED}, ${JSON.stringify(check)}::jsonb, now())
        on conflict (clave_ajuste) do update set valor_ajuste = excluded.valor_ajuste, modificado_en = excluded.modificado_en`
    },
    notify: (key, message) =>
      withAfterCommit(async (afterCommit) => {
        await storeInternalNotifications(notificationScope(prisma, afterCommit, systemNow()), {
          eventType: AUTHORITIES_CHANGED,
          deduplicationKey: `${AUTHORITIES_CHANGED}:${key}`,
          recipientIds: await recipientsOn(prisma).administrators(),
          title: "Entidades de firma",
          message,
          resourceType: null,
          resourceId: null,
        })
      }),
  }
}
