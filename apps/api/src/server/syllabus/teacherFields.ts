import { CAMPUS_FIELD, COREQUISITES_FIELD, FORMATION_FIELD } from "@silabos/shared/lib/teacherFormation"
import { phpTrim } from "../configuration/phpValues"
import { isDocument, plainText, type TemplateDefinition } from "../configuration/templateRuntime"

export { CAMPUS_FIELD, COREQUISITES_FIELD, FORMATION_FIELD }

const TEXT_ONLY: TemplateDefinition = { document: {}, variables: {}, blocks: {} }

export function documentText(value: unknown): string {
  return isDocument(value) ? phpTrim(plainText(value, TEXT_ONLY)) : ""
}
