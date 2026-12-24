import { pathName } from "./slug"

export function supportDocumentsFolder(owner: { faculty: string; career: string } | null): string {
  return owner === null ? "documentos-apoyo/institucional" : `documentos-apoyo/${pathName(owner.faculty, "facultad")}/${pathName(owner.career, "carrera")}`
}
