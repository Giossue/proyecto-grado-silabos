import { describe, expect, it } from "vitest"
import type { TemplateField, TemplateSectionPayload } from "@/api/template"
import { draftPayload, NO_TABLES, temporaryId, type DraftState } from "@/components/domain/configuration/templateDraftState"
import type { DocumentLayout, DocumentStyleDraft } from "@/lib/documentLayout"
import type { BlockDefinition } from "@silabos/shared/lib/blocks/types"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

const layout: DocumentLayout = { margin_cm: 2, title_font_size: 14, section_font_size: 12, body_font_size: 11 }
const content: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Texto" }] }] }
const field = (id: string, changes: Partial<TemplateField> = {}): TemplateField => ({ id, key: id, label: id, quien_llena: "carrera", content, ...changes })
const section = (fields: TemplateField[]): TemplateSectionPayload => ({ id: "s1", key: "uno", title: "  Uno  ", orientation: "portrait", fields })
const state = (changes: Partial<DraftState> = {}): DraftState => ({ sections: [], title: "Sílabo", layout, style: null, tables: NO_TABLES, variables: null, presets: null, ...changes })

describe("draftPayload", () => {
  it("arma el cuerpo con las claves en el orden del servidor y solo lo opcional que cambió", () => {
    const created = temporaryId()
    const definition = { label: "Tabla" } as unknown as BlockDefinition
    const style = { paper: "letter" } as unknown as DocumentStyleDraft
    const body = draftPayload(state({
      sections: [section([
        field("fijo", { label: "  Fijo  ", quien_llena: "institucional", help: "  Ayuda  ", label_in_document: false }),
        field(created, { key: "nuevo", show_if: { response: "r1", options: ["si"] } }),
      ])],
      title: "   ",
      style,
      tables: { diseno: { definition, design: null }, codigo: { definition, design: null, code: true } },
      variables: { facultad: { etiqueta: "Facultad" } } as unknown as DraftState["variables"],
      presets: [],
    }), "Título guardado")

    expect(Object.keys(body)).toEqual(["version", "new_fields", "title", "layout", "document", "sections", "teacher_fields", "block_changes", "block_code", "variables", "presets"])
    expect(body.new_fields).toEqual(["nuevo"])
    expect(body.title).toBe("Título guardado")
    expect(body.document).toBe(style)
    expect(body.sections).toEqual([{ key: "uno", title: "Uno", orientation: "portrait", fields: [
      { key: "fijo", label: "Fijo", quien_llena: "institucional", content, label_in_document: false, help: "Ayuda" },
      { key: "nuevo", label: created, quien_llena: "carrera", content, show_if: { response: "r1", options: ["si"] } },
    ] }])
    expect(body.teacher_fields).toEqual(["nuevo"])
    expect(body.block_changes).toEqual({ diseno: definition })
    expect(body.block_code).toEqual({ codigo: definition })
  })

  it("no envía lo opcional cuando no hay cambios y guarda el contenido tal cual", () => {
    const body = draftPayload(state({ sections: [section([field("libre", { help: "   ", show_if: null })])] }), "Otro")

    expect(Object.keys(body)).toEqual(["version", "title", "layout", "sections", "teacher_fields"])
    expect(body.title).toBe("Sílabo")
    expect(body.layout).toBe(layout)
    expect(Object.keys(body.sections[0]!.fields[0]!)).toEqual(["key", "label", "quien_llena", "content"])
    expect(body.sections[0]!.fields[0]!.content).toBe(content)
  })
})
