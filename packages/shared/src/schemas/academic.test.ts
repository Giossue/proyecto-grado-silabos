// @vitest-environment node
import { describe, expect, it } from "vitest"
import { schemaErrors } from "./issues"
import { careerSchema, CODE_FORMAT_MESSAGE, CODE_MAX, facultySchema, MALLA_STATE_LABELS, mallaSchema, mallaTargetSchema, parallelsSchema, periodSchema, requirementSchema, STUDY_MODALITIES, studyModalityLabel, subjectSchema } from "./academic"

const UUID = "01a1c5ba-2222-7000-8000-999999999999"

describe("academic schemas", () => {
  it("does not validate nor keep the faculty libraries an old client sends", async () => {
    const schema = facultySchema({ updating: false })
    const sent = { nombre: "FCA", catalog_libraries: ["A1", "A1", "con espacio"] }
    expect(await schemaErrors(schema, sent)).toEqual({})
    expect(await schema.parseAsync(sent)).not.toHaveProperty("catalog_libraries")
  })

  it("no longer asks for a campus nor a requirement type", async () => {
    expect(await schemaErrors(facultySchema({ updating: false }), { nombre: "FCA" })).toEqual({})
    expect(await schemaErrors(requirementSchema({ subjectId: UUID, hasSubject: true }), { subject_id: UUID, requirement_id: "01a1c5ba-2222-7000-8000-111111111111" })).toEqual({})
  })

  it("validate a faculty with its unique name", async () => {
    expect(await schemaErrors(facultySchema({ nameAvailable: async () => false, updating: false }), { nombre: "Ciencias" })).toEqual({ nombre: ["Ya existe una facultad con ese nombre."] })
  })

  it("validate a career with its unique code", async () => {
    const schema = careerSchema({ facultyExists: async () => true, codeAvailable: async () => false, updating: false })
    expect(await schemaErrors(schema, { faculty_id: UUID, code: "ADM", nombre: "Administración" })).toEqual({
      code: ["Ya existe una carrera con ese código."],
    })
  })

  it("store study modalities as technical values and show them with their labels", async () => {
    const schema = mallaSchema({ codeAvailable: async () => true, updating: false })
    const malla = { code: "SW-9", cycle_count: 8 }
    expect(Object.keys(careerSchema({ updating: false }).shape)).not.toContain("modality")
    expect(STUDY_MODALITIES).toEqual(["presencial", "hibrida", "en_linea"])
    expect(STUDY_MODALITIES.map(studyModalityLabel)).toEqual(["Presencial", "Híbrida", "En línea"])
    expect(studyModalityLabel(null)).toBeNull()
    expect(await schemaErrors(schema, { ...malla, modality: "en_linea" })).toEqual({})
    expect(Object.keys(await schemaErrors(schema, { ...malla, modality: "En línea" }))).toEqual(["modality"])
    for (const modality of ["semipresencial", "a_distancia"]) {
      expect(Object.keys(await schemaErrors(schema, { ...malla, modality }))).toEqual(["modality"])
      expect(Object.keys(await schemaErrors(subjectSchema(), { modality }))).toContain("modality")
    }
  })

  it("validate period dates, and the order of the dates when editing", async () => {
    expect(await schemaErrors(periodSchema({ startsOn: "2026-05-01", creating: false }), { starts_on: "2026-05-01", ends_on: "2026-04-01" })).toEqual({
      ends_on: ["El campo fecha de fin debe ser una fecha posterior o igual a fecha de inicio."],
    })
    expect(await schemaErrors(periodSchema({ startsOn: "x", creating: true }), { starts_on: "x" })).toEqual({
      starts_on: ["El campo fecha de inicio debe ser una fecha válida."],
      ends_on: ["El campo fecha de fin es obligatorio."],
    })
  })

  it("validate subjects, requirements and parallels", async () => {
    expect(await schemaErrors(subjectSchema(), { code: "A1", nombre: "Mate", cycle: 1, organization_unit: "basica", creditos: "x", horas_totales: 1.5, horas_ac: -1, horas_pae: 1, horas_aa: 1 })).toEqual({
      creditos: ["El campo CRED debe ser un número."],
      horas_totales: ["La suma de ACD, APE y AA debe ser un número entero."],
      horas_ac: ["El campo ACD debe ser al menos 0."],
    })
    expect(await schemaErrors(requirementSchema({ subjectId: UUID, hasSubject: true }), { subject_id: UUID, requirement_id: UUID, type: "correquisito" })).toEqual({
      requirement_id: ["Los campos materia requisito y materia deben ser diferentes."],
    })
    expect(await schemaErrors(parallelsSchema(), { subject_id: UUID, codes: ["A", "A"], shift: "matutina" })).toEqual({
      user_id: ["Seleccione el docente del paralelo."],
      "codes.0": ["El campo código de paralelo tiene un valor duplicado."],
      "codes.1": ["El campo código de paralelo tiene un valor duplicado."],
    })
    expect(await schemaErrors(parallelsSchema(), { subject_id: UUID, codes: ["d", "E", "A1", "NOCTURNO10"], shift: "matutina", user_id: UUID })).toEqual({})
    expect(await schemaErrors(parallelsSchema(), { subject_id: UUID, codes: ["A", "Ñ", "A 1", "NOCTURNO101"], shift: "matutina", user_id: UUID })).toEqual({
      "codes.1": ["El paralelo solo admite letras sin tilde y números, hasta 10 caracteres."],
      "codes.2": ["El paralelo solo admite letras sin tilde y números, hasta 10 caracteres."],
      "codes.3": ["El paralelo solo admite letras sin tilde y números, hasta 10 caracteres."],
    })
  })

  it("validate a new malla: code unique in the career, modality and cycles, without a state", async () => {
    const taken = mallaSchema({ codeAvailable: async () => false, updating: false })
    expect(await schemaErrors(taken, { code: "SW-8", modality: "presencial", cycle_count: 0 })).toEqual({
      code: ["Ya existe una malla con ese código en esta carrera."],
      cycle_count: ["El campo cantidad de ciclos debe ser al menos 1."],
    })
    expect(await schemaErrors(taken, {})).toEqual({
      code: ["El campo código es obligatorio."],
      modality: ["El campo modalidad es obligatorio."],
      cycle_count: ["El campo cantidad de ciclos es obligatorio."],
    })
    const free = mallaSchema({ codeAvailable: async () => true, updating: false })
    expect(await schemaErrors(free, { code: "SW-8", modality: "hibrida", cycle_count: 9 })).toEqual({})
    expect(Object.keys(free.shape)).not.toContain("name")
    expect(Object.keys(free.shape)).not.toContain("state")
  })

  it("a malla code follows the career and subject code rules: at most CODE_MAX characters", async () => {
    const schema = mallaSchema({ codeAvailable: async () => true, updating: false })
    expect(await schemaErrors(schema, { code: "X".repeat(CODE_MAX), modality: "presencial", cycle_count: 9 })).toEqual({})
    expect(await schemaErrors(schema, { code: "X".repeat(CODE_MAX + 1), modality: "presencial", cycle_count: 9 })).toEqual(
      await schemaErrors(careerSchema({ updating: false }).pick({ code: true }), { code: "X".repeat(CODE_MAX + 1) }),
    )
  })

  it("career, malla and subject codes admit only unaccented letters, numbers and single hyphens", async () => {
    const schemas = {
      career: careerSchema({ updating: false }).pick({ code: true }),
      careerEdit: careerSchema({ updating: true }).pick({ code: true }),
      malla: mallaSchema({ updating: false }).pick({ code: true }),
      mallaEdit: mallaSchema({ updating: true }).pick({ code: true }),
      subject: subjectSchema().pick({ code: true }),
    }
    for (const [name, schema] of Object.entries(schemas)) {
      for (const code of ["SW", "sw-8", "SW-B1-001", "101", "  SW-10  "]) expect(await schemaErrors(schema, { code }), `${name} ${code}`).toEqual({})
      for (const code of ["SW 8", "SW_8", "SW/8", "SW.8", "Año-1", "SW--8", "-SW", "SW-", "Malla (SW)"]) {
        expect(await schemaErrors(schema, { code }), `${name} ${JSON.stringify(code)}`).toEqual({ code: [CODE_FORMAT_MESSAGE] })
      }
    }
    expect(CODE_FORMAT_MESSAGE).toBe("El código solo admite letras sin tilde, números y guiones simples (por ejemplo SW-B1-001).")
  })

  it("does not ask whether a badly formed code is already taken", async () => {
    let asked = 0
    const schema = mallaSchema({ codeAvailable: async () => { asked++; return false }, updating: false })
    expect(await schemaErrors(schema, { code: "SW 8", modality: "presencial", cycle_count: 9 })).toEqual({ code: [CODE_FORMAT_MESSAGE] })
    expect(asked).toBe(0)
  })

  it("a malla is only vigente or cerrada", async () => {
    const schema = mallaSchema({ codeAvailable: async () => true, updating: true })
    expect(await schemaErrors(schema, { state: "en_transicion" })).toEqual({ state: ["El valor seleccionado en estado no es válido."] })
    expect(await schemaErrors(schema, { state: "cerrada" })).toEqual({})
    expect(MALLA_STATE_LABELS).toEqual({ vigente: "Vigente", cerrada: "Cerrada" })
  })

  it("a malla has no resolution: the field is ignored, not validated", async () => {
    const schema = mallaSchema({ codeAvailable: async () => true, updating: true })
    expect(await schemaErrors(schema, { resolution: "R".repeat(500) })).toEqual({})
    expect(Object.keys(schema.shape)).not.toContain("resolution")
  })

  it("validate a malla edit: every field optional, no cycle count", async () => {
    const schema = mallaSchema({ codeAvailable: async () => true, updating: true })
    expect(await schemaErrors(schema, {})).toEqual({})
    expect(await schemaErrors(schema, { state: "cerrada" })).toEqual({})
    expect(await schemaErrors(schema, { code: "", state: "x" })).toEqual({ code: ["El campo código es obligatorio."], state: ["El valor seleccionado en estado no es válido."] })
    expect(await schemaErrors(mallaSchema({ codeAvailable: async () => false, updating: true }), { code: "SW-9" })).toEqual({ code: ["Ya existe una malla con ese código en esta carrera."] })
  })

  it("require the malla that receives subjects and check it belongs to the career", async () => {
    expect(await schemaErrors(mallaTargetSchema({ mallaExists: async () => true }), {})).toEqual({ malla_id: ["El campo malla es obligatorio."] })
    expect(await schemaErrors(mallaTargetSchema({ mallaExists: async () => false }), { malla_id: UUID })).toEqual({ malla_id: ["El valor seleccionado en malla no es válido."] })
    expect(await schemaErrors(mallaTargetSchema({ mallaExists: async () => true }), { malla_id: UUID })).toEqual({})
  })
})
