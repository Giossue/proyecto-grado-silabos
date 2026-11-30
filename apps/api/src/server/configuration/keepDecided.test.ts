// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import type { PhpRecord } from "./phpValues"
import { writableProfileContext } from "./subjectProfile"
import { DECIDED_FIELD_REMOVED, keepDecided } from "./subjectProfileWriteStore"
import { fakeTemplateStore, fieldId, goldenFields, goldenTemplate, type FakeTemplateWorld } from "./testing"

const SUBJECT = "01a1c5bc-7a00-7000-8000-0000000000aa"
const CAREER = "01a1c5bc-79ca-7331-8f0f-66d63f61c699"
const DESCRIPCION = fieldId(goldenFields.findIndex((field) => field.key === "descripcion"))
const OBJETIVO = fieldId(goldenFields.findIndex((field) => field.key === "objetivo_general"))
const filled: PhpRecord = { type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text: "Descripción" }] }] }

let templates: FakeTemplateWorld
let withSyllabi: string[]

const work = () => ({
  subjectsInProgress: async () => withSyllabi,
  profileContext: () => writableProfileContext(fakeTemplateStore(templates)),
})

const clearing = async () => {
  templates.values = []
  return "hecho"
}

beforeEach(() => {
  templates = { template: goldenTemplate(), values: [{ fieldId: DESCRIPCION, subjectId: SUBJECT, value: filled }] }
  withSyllabi = [SUBJECT]
})

describe("keepDecided", () => {
  it("rejects leaving a field undecided in a subject that already has syllabi", async () => {
    await expect(keepDecided(work(), CAREER, [SUBJECT], clearing)).rejects.toMatchObject({ errors: { values: [DECIDED_FIELD_REMOVED] } })
  })

  it("rejects it even when the same save decides another field", async () => {
    await expect(
      keepDecided(work(), CAREER, [SUBJECT], async () => {
        templates.values = [{ fieldId: OBJETIVO, subjectId: SUBJECT, value: filled }]
        return "hecho"
      }),
    ).rejects.toMatchObject({ errors: { values: [DECIDED_FIELD_REMOVED] } })
  })

  it("allows clearing while the subject has no syllabi", async () => {
    withSyllabi = []
    expect(await keepDecided(work(), CAREER, [SUBJECT], clearing)).toBe("hecho")
  })

  it("allows rewriting a field that stays decided", async () => {
    expect(
      await keepDecided(work(), CAREER, [SUBJECT], async () => {
        templates.values = [{ fieldId: DESCRIPCION, subjectId: SUBJECT, value: { ...filled } }]
        return "hecho"
      }),
    ).toBe("hecho")
  })
})
