import { isUuid } from "../academic/structure"
import { requestRoot } from "../http/request"
import { fileBase64, fileModifiedAt, publicPath } from "../http/storage"
import { storageWriter } from "../http/storageWriter"
import { localFile, storedFile, type FileSource } from "../storage/fileSource"
import { LOGO_DISK, type LogoStore, type StoredFaculty, type StoredLogo } from "../shared/logoStore"

export type { LogoStore, StoredFaculty, StoredLogo }

const DISK = LOGO_DISK
const INSTITUTION_PATH = "logos/institucion.png"
const DEFAULT_INSTITUTION = "images/silabo/logo-universidad.png"
const DEFAULT_FACULTY = "images/silabo/facultad.jpeg"

export const LOGO_MEMORY_MS = 60_000

const rememberedVersions = new WeakMap<LogoStore, Map<string, { version: string; until: number }>>()

async function rememberedVersion<T extends string | null>(store: LogoStore, key: string, read: () => Promise<T>): Promise<string | T> {
  const known = rememberedVersions.get(store) ?? new Map<string, { version: string; until: number }>()
  rememberedVersions.set(store, known)
  const kept = known.get(key)
  if (kept !== undefined && kept.until > Date.now()) return kept.version
  const version = await read()
  if (version === null) known.delete(key)
  else known.set(key, { version, until: Date.now() + LOGO_MEMORY_MS })
  return version
}

async function existing(disk: string, relative: string): Promise<FileSource | null> {
  const storage = storageWriter()
  return (await storage.stat(disk, relative)) !== null ? storedFile(storage, disk, relative) : null
}

export async function institutionFile(): Promise<FileSource> {
  return (await existing(DISK, INSTITUTION_PATH)) ?? localFile(publicPath(DEFAULT_INSTITUTION))
}

export async function institutionPath(): Promise<string> {
  return (await institutionFile()).key
}

async function storedPath(logo: StoredLogo | null): Promise<FileSource | null> {
  const disk = logo === null ? DISK : logo.disk
  const relative = logo?.path
  return typeof relative === "string" && relative !== "" ? existing(disk, relative) : null
}

export async function facultyFile(faculty: StoredFaculty | null): Promise<FileSource> {
  return (await storedPath(faculty?.logo ?? null)) ?? localFile(publicPath(DEFAULT_FACULTY))
}

export async function facultyPath(faculty: StoredFaculty | null): Promise<string> {
  return (await facultyFile(faculty)).key
}

async function findFaculty(id: unknown, store: LogoStore): Promise<StoredFaculty | null> {
  return typeof id === "string" && isUuid(id) ? store.faculty(id) : null
}

export async function facultyIsConfigured(faculty: StoredFaculty | null): Promise<boolean> {
  const logo = faculty?.logo ?? null
  return logo !== null && logo.classification === "logo_facultad" && (await storedPath(logo)) !== null
}

export async function institutionUrl(request: Request): Promise<string> {
  return `${requestRoot(request)}/logos/institucion?v=${await fileModifiedAt(await institutionFile())}`
}

async function facultyVersion(faculty: StoredFaculty): Promise<string | null> {
  return (await facultyIsConfigured(faculty)) ? fileModifiedAt(await facultyFile(faculty)) : null
}

const facultyLogoUrl = (request: Request, faculty: StoredFaculty, version: string): string => `${requestRoot(request)}/logos/facultad/${faculty.id}?v=${version}`

export async function configuredFacultyUrl(request: Request, faculty: StoredFaculty | null): Promise<string | null> {
  const version = faculty === null ? null : await facultyVersion(faculty)
  return faculty === null || version === null ? null : facultyLogoUrl(request, faculty, version)
}

export async function defaultFacultyUrl(request: Request): Promise<string> {
  return `${requestRoot(request)}/${DEFAULT_FACULTY}?v=${await fileModifiedAt(publicPath(DEFAULT_FACULTY))}`
}

export async function facultyUrl(request: Request, facultyId: unknown, store: LogoStore): Promise<string> {
  return (await configuredFacultyUrl(request, await findFaculty(facultyId, store))) ?? defaultFacultyUrl(request)
}

export async function presentationLogos(request: Request, facultyId: unknown, store: LogoStore): Promise<{ institution: string; faculty: string }> {
  const institution = await rememberedVersion(store, INSTITUTION_PATH, async () => fileModifiedAt(await institutionFile()))
  const faculty = await findFaculty(facultyId, store)
  const version = faculty === null ? null : await rememberedVersion(store, `${faculty.id}:${faculty.logo?.path ?? ""}`, () => facultyVersion(faculty))
  return {
    institution: `${requestRoot(request)}/logos/institucion?v=${institution}`,
    faculty: faculty === null || version === null ? await defaultFacultyUrl(request) : facultyLogoUrl(request, faculty, version),
  }
}

export async function embeddedLogos(facultyId: string | null, store: LogoStore): Promise<{ institution: string; faculty: string }> {
  return {
    institution: await fileBase64(await institutionFile()),
    faculty: await fileBase64(await facultyFile(await findFaculty(facultyId, store))),
  }
}
