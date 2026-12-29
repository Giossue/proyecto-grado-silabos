// @vitest-environment node
import { describe, expect, it } from "vitest"
import { readBook, xlsx } from "../excel/testing"
import { importTeachers, importUsers, teacherImportTemplate, userImportTemplate, type IdentityImportDeps } from "./imports"
import { account, ACTOR, CAREER, COOKIE, FORBIDDEN, grant, harness, NOW, OTHER_CAREER, type Harness } from "./testing"

const USERS = ["Nombres", "Apellidos", "Cédula", "Correo", "Rol", "Carrera"]
const TEACHERS = ["Nombres", "Apellidos", "Cédula", "Correo"]

function importDeps(test: Harness): IdentityImportDeps {
  return {
    ...test.deps,
    now: () => NOW,
    store: {
      activeCareers: async () =>
        test.identity.careers.filter((career) => career.active).map((career) => ({ id: career.id, name: career.label, code: career.label.slice(0, 3).toUpperCase(), label: career.label })),
      templateCareerLabels: async () => test.identity.careers.filter((career) => career.active).map((career) => career.label).sort(),
    },
  }
}

function upload(path: string, file: Buffer | null, fields: Record<string, string> = {}): Request {
  const form = new FormData()
  if (file !== null) form.append("file", new File([new Uint8Array(file)], "datos.xlsx"))
  for (const [name, value] of Object.entries(fields)) form.append(name, value)
  return new Request(`http://localhost:3000${path}`, {
    method: "POST",
    headers: { accept: "application/json", referer: "http://localhost:3000/usuarios", "sec-fetch-site": "same-origin", cookie: COOKIE },
    body: form,
  })
}

const download = (path: string) => new Request(`http://localhost:3000${path}`, { headers: { accept: "application/json", referer: "http://localhost:3000/usuarios", cookie: COOKIE } })
const users = (test: Harness, file: Buffer | null, fields: Record<string, string> = {}) => importUsers(upload("/api/v1/admin/users/import", file, fields), importDeps(test))
const teachers = (test: Harness, file: Buffer | null, fields: Record<string, string> = {}) =>
  importTeachers(upload("/api/v1/coordination/academic/teachers/import", file, fields), importDeps(test))
const json = async (response: Response) => JSON.parse(await response.text())
const errorsOf = (body: { rows: { errors: string[] }[] }) => body.rows.map((row) => row.errors)
const emails = (test: Harness) => test.identity.accounts.map((row) => row.email)

function coordination(): Harness {
  const test = harness({ role: "coordinador", careerId: CAREER })
  test.identity.accounts[0] = account({ id: ACTOR, name: "COORDINADOR DEMO", email: "coordinador@silabos.test" })
  return test
}

describe("POST /api/v1/admin/users/import", () => {
  it("previews, then imports the users in one transaction with their invitations after commit", async () => {
    const test = harness()
    const file = await xlsx([USERS, ["Ana Luz", "Uno Cinco", "0102030426", "Ana.Uno@silabos.test", "Docente", "software"], ["Luis Pedro", "Dos Tres", "0102030434", "luis.dos@silabos.test", "bibliotecario", ""]])
    const preview = await users(test, file)
    expect(await preview.text()).toBe(
      '{"rows":[{"line":2,"values":{"nombre":"Ana Luz Uno Cinco","cedula":"0102030426","correo":"Ana.Uno@silabos.test","rol":"Docente","carrera":"software"},"errors":[]},' +
        '{"line":3,"values":{"nombre":"Luis Pedro Dos Tres","cedula":"0102030434","correo":"luis.dos@silabos.test","rol":"bibliotecario","carrera":""},"errors":[]}],"valid":true,"created":0}',
    )
    expect(emails(test)).not.toContain("ana.uno@silabos.test")
    const created = await json(await users(test, file, { confirm: "1" }))
    expect(created).toMatchObject({ valid: true, created: 2 })
    expect(emails(test)).toEqual(expect.arrayContaining(["ana.uno@silabos.test", "luis.dos@silabos.test"]))
    const ana = test.identity.accounts.find((row) => row.email === "ana.uno@silabos.test")!
    expect(test.identity.grants.find((row) => row.userId === ana.id)).toMatchObject({ role: "docente", careerId: CAREER })
    expect(test.identity.mails.map((mail) => mail.to)).toEqual(["ana.uno@silabos.test", "luis.dos@silabos.test"])
  })

  it("reports row errors and creates nothing", async () => {
    const test = harness()
    const file = await xlsx([
      USERS,
      ["Ana", "Uno", "0102030426", "ana.uno@silabos.test", "Docente", "Carrera inexistente"],
      ["Luis Pedro", "Dos Tres", "0102030434", "luis.dos@silabos.test", "Bibliotecario", ""],
      ["Eva Pedro", "", "0102030442", "eva.dos@silabos.test", "Bibliotecario", ""],
      ["Rita", "Cuatro", "0102030459", "admin@silabos.test", "Rector", ""],
      ["Pía", "Siete", "0102030426", "ANA.UNO@silabos.test", "Coordinador", ""],
    ])
    const body = await json(await users(test, file, { confirm: "1" }))
    expect(body).toMatchObject({ valid: false, created: 0 })
    expect(errorsOf(body)).toEqual([
      ["La carrera «Carrera inexistente» no existe o está inactiva. Elija una de la lista de la plantilla."],
      [],
      ["Los apellidos son obligatorios."],
      ["Ya existe una cuenta con este correo.", "El valor seleccionado en rol no es válido.", "Seleccione la carrera que limita este rol."],
      ["Seleccione la carrera que limita este rol.", "El correo se repite en la fila 2.", "La cédula se repite en la fila 2."],
    ])
    expect(emails(test)).toEqual(["admin@silabos.test"])
    expect(test.identity.mails).toEqual([])
  })

  it("dice qué código escribir cuando el nombre de la carrera se repite en dos facultades, y acepta ese código", async () => {
    const test = harness()
    const repeated = { ...importDeps(test) }
    repeated.store = {
      ...repeated.store,
      activeCareers: async () => [
        { id: CAREER, name: "Software", code: "SOF-ING", label: "Software · SOF-ING" },
        { id: OTHER_CAREER, name: "Software", code: "102", label: "Software · 102" },
      ],
    }
    const check = async (career: string) => {
      const file = await xlsx([USERS, ["Ana", "Uno", "0102030426", "ana.uno@silabos.test", "Docente", career]])
      return json(await importUsers(upload("/api/v1/admin/users/import", file), repeated))
    }
    expect(errorsOf(await check("software"))).toEqual([["Hay varias carreras con el nombre «software». Escriba el código de la que corresponda: «SOF-ING» o «102»."]])
    for (const career of ["sof-ing", "102", "Software · SOF-ING", "Software · 102"]) expect(errorsOf(await check(career))).toEqual([[]])
  })

  it("marca en su fila al segundo coordinador de una carrera, esté ya en el sistema o en el mismo archivo", async () => {
    const test = harness()
    test.identity.accounts.push(account({ id: "01a1c5bc-3333-7000-8000-000000000001", name: "COORDINADORA ACTUAL", email: "actual@silabos.test" }))
    test.identity.grants.push(grant({ id: "01a1c5bc-3333-7000-8000-0000000000a1", userId: "01a1c5bc-3333-7000-8000-000000000001", role: "coordinador", careerId: CAREER }))
    const file = await xlsx([
      USERS,
      ["Ana", "Uno", "0102030426", "ana.uno@silabos.test", "Coordinador", "Software"],
      ["Eva", "Dos", "0102030434", "eva.dos@silabos.test", "Coordinador", "Derecho"],
      ["Luz", "Tres", "0102030442", "luz.tres@silabos.test", "Coordinador", "DER"],
      ["Pía", "Seis", "0102030459", "pia.seis@silabos.test", "Docente", "Software"],
    ])
    const body = await json(await users(test, file))
    expect(body.valid).toBe(false)
    expect(errorsOf(body)).toEqual([
      ["La carrera ya tiene como coordinador a COORDINADORA ACTUAL. El reemplazo se realiza en «Usuarios y roles»."],
      [],
      ["La carrera ya tiene un coordinador en la fila 3."],
      [],
    ])
  })

  it("marca la fila aunque quien coordina la carrera sea quien importa", async () => {
    const test = harness()
    test.identity.grants.push(grant({ id: "01a1c5bc-3333-7000-8000-0000000000a2", userId: ACTOR, role: "coordinador", careerId: CAREER }))
    const file = await xlsx([USERS, ["Ana", "Uno", "0102030426", "ana.uno@silabos.test", "Coordinador", "Software"]])
    expect(errorsOf(await json(await users(test, file)))).toEqual([["La carrera ya tiene como coordinador a ADMINISTRACION DEMO. El reemplazo se realiza en «Usuarios y roles»."]])
  })

  it("rejects names over the form limit", async () => {
    const test = harness()
    const file = await xlsx([USERS, ["Ana Luz", "B".repeat(91), "0102030418", "largo2@silabos.test", "Administrador", ""]])
    const body = await json(await users(test, file, { confirm: "1" }))
    expect(errorsOf(body)).toEqual([["Los apellidos admiten hasta 90 caracteres."]])
    expect(body.created).toBe(0)
  })

  it("creates nothing when a row fails and accepts addresses with a domain literal", async () => {
    const test = harness()
    test.identity.accounts.push(account({ id: "01a1c5bc-3333-7000-8000-000000000001", name: "COORDINADORA ACTUAL", email: "actual@silabos.test" }))
    test.identity.grants.push(grant({ id: "01a1c5bc-3333-7000-8000-0000000000a1", userId: "01a1c5bc-3333-7000-8000-000000000001", role: "coordinador", careerId: CAREER }))
    const file = await xlsx([USERS, ["Luis", "Dos", "0102030434", "luis.dos@silabos.test", "Bibliotecario", ""], ["Nuevo", "Coordinador", "0102030467", "nuevo@silabos.test", "Coordinador", "Software"]])
    const rejected = await users(test, file, { confirm: "1" })
    expect(await json(rejected)).toMatchObject({ valid: false, created: 0 })
    expect(emails(test)).not.toContain("luis.dos@silabos.test")
    expect(test.identity.mails).toEqual([])
    const unusual = await xlsx([USERS, ["Ana", "Uno", "0102030475", "ana+uno@[127.0.0.1]", "Bibliotecario", ""]])
    expect((await users(test, unusual)).status).toBe(200)
  })

  it("rolls everything back when the career gets a coordinator between the check and the import", async () => {
    const test = harness()
    const deps = importDeps(test)
    const transaction = deps.accounts.transaction
    deps.accounts = {
      ...deps.accounts,
      transaction: (work) => {
        test.identity.accounts.push(account({ id: "01a1c5bc-3333-7000-8000-000000000001", name: "COORDINADORA ACTUAL", email: "actual@silabos.test" }))
        test.identity.grants.push(grant({ id: "01a1c5bc-3333-7000-8000-0000000000a1", userId: "01a1c5bc-3333-7000-8000-000000000001", role: "coordinador", careerId: CAREER }))
        return transaction(work)
      },
    }
    const file = await xlsx([USERS, ["Luis", "Dos", "0102030434", "luis.dos@silabos.test", "Bibliotecario", ""], ["Nuevo", "Coordinador", "0102030467", "nuevo@silabos.test", "Coordinador", "Software"]])
    const rejected = await importUsers(upload("/api/v1/admin/users/import", file, { confirm: "1" }), deps)
    expect(rejected.status).toBe(422)
    expect(emails(test)).not.toContain("luis.dos@silabos.test")
    expect(test.identity.mails).toEqual([])
  })

  it("requires a valid cédula, restores the leading zero lost by Excel and stores it", async () => {
    const test = harness()
    const file = await xlsx([
      USERS,
      ["Ana", "Uno", "", "ana.uno@silabos.test", "Bibliotecario", ""],
      ["Eva", "Dos", "0102030406", "eva.dos@silabos.test", "Bibliotecario", ""],
      ["Luz", "Tres", "102030400", "luz.tres@silabos.test", "Bibliotecario", ""],
    ])
    const body = await json(await users(test, file, { confirm: "1" }))
    expect(errorsOf(body)).toEqual([["El campo cédula es obligatorio."], ["La cédula no es válida: escriba los 10 dígitos."], []])
    expect(body.created).toBe(0)

    const fixed = await xlsx([USERS, ["Luz", "Tres", "102030400", "luz.tres@silabos.test", "Bibliotecario", ""]])
    expect(await json(await users(test, fixed, { confirm: "1" }))).toMatchObject({ valid: true, created: 1 })
    expect(test.identity.accounts.find((row) => row.email === "luz.tres@silabos.test")).toMatchObject({ idNumber: "0102030400" })
  })

  it("rejects a cédula that another account has or that repeats in the file", async () => {
    const test = harness()
    Object.assign(test.identity.accounts[0]!, { idNumber: "0102030400" })
    const file = await xlsx([
      USERS,
      ["Ana", "Uno", "0102030400", "ana.uno@silabos.test", "Bibliotecario", ""],
      ["Eva", "Dos", "1710034065", "eva.dos@silabos.test", "Bibliotecario", ""],
      ["Luz", "Tres", "1710034065", "luz.tres@silabos.test", "Bibliotecario", ""],
    ])
    expect(errorsOf(await json(await users(test, file)))).toEqual([["Ya existe una cuenta con esta cédula."], [], ["La cédula se repite en la fila 3."]])
  })

  it("is only for administrators, before opening the upload", async () => {
    const test = coordination()
    expect((await users(test, null)).status).toBe(403)
    const file = await xlsx([USERS, ["Ana", "Uno", "0102030483", "ana@silabos.test", "Bibliotecario", ""]])
    expect(await (await users(test, file)).text()).toBe(FORBIDDEN)
  })
})

describe("GET /api/v1/admin/users/import-template", () => {
  it("downloads the users template with role and career lists", async () => {
    const test = harness()
    const response = await userImportTemplate(download("/api/v1/admin/users/import-template"), importDeps(test))
    expect(response.headers.get("content-disposition")).toBe("attachment; filename=plantilla-usuarios.xlsx")
    const book = await readBook(Buffer.from(await response.arrayBuffer()))
    const sheet = book.getWorksheet("Datos")!
    expect(["A1", "B1", "E1", "H1"].map((cell) => sheet.getCell(cell).value)).toEqual(["Nombres", "Apellidos", "Rol", "Indicaciones"])
    expect(sheet.getCell("E2").dataValidation).toMatchObject({ type: "list", formulae: ["Listas!$E$1:$E$4"] })
    expect(sheet.getCell("F2").dataValidation).toMatchObject({ type: "list", formulae: ["Listas!$F$1:$F$2"] })
    expect(String(sheet.getCell("H2").value)).toContain("Nombres")
    expect(book.getWorksheet("Listas")!.getCell("F1").value).toBe("Derecho")
    expect(await (await userImportTemplate(download("/api/v1/admin/users/import-template"), importDeps(coordination()))).text()).toBe(FORBIDDEN)
  })
})

describe("POST /api/v1/coordination/academic/teachers/import", () => {
  it("imports teachers of the coordination career and others cannot", async () => {
    const test = coordination()
    const repeated = await xlsx([TEACHERS, ["Doc Ana", "Uno Mía", "3001234503", "doc.uno@silabos.test"], ["Doc Ana", "Dos Mía", "3001234503", "doc.uno@silabos.test"]])
    expect(await json(await teachers(test, repeated, { confirm: "1" }))).toMatchObject({ valid: false, created: 0 })
    const file = await xlsx([TEACHERS, ["Doc Ana", "Uno Mía", "3001234503", "doc.uno@silabos.test"]])
    expect(await json(await teachers(test, file, { confirm: "1" }))).toMatchObject({ valid: true, created: 1 })
    const created = test.identity.accounts.find((row) => row.email === "doc.uno@silabos.test")!
    expect(test.identity.grants.find((row) => row.userId === created.id)).toMatchObject({ role: "docente", careerId: CAREER })
    expect(test.identity.mails.map((mail) => mail.to)).toEqual(["doc.uno@silabos.test"])
    const teacher = harness({ role: "docente", careerId: CAREER })
    expect(await (await teachers(teacher, file)).text()).toBe(FORBIDDEN)
  })

  it("stores the cédula of new teachers and does not change the one of an existing account", async () => {
    const test = coordination()
    test.identity.accounts.push(account({ id: "01a1c5bc-5555-7000-8000-000000000001", email: "existente@silabos.test" }))
    Object.assign(test.identity.accounts.at(-1)!, { idNumber: "3001234560" })
    const file = await xlsx([TEACHERS, ["Doc", "Nuevo", "0102030400", "nuevo@silabos.test"], ["Doc", "Existente", "3001234560", "existente@silabos.test"]])
    expect(await json(await teachers(test, file, { confirm: "1" }))).toMatchObject({ valid: true, created: 2 })
    expect(test.identity.accounts.find((row) => row.email === "nuevo@silabos.test")).toMatchObject({ idNumber: "0102030400" })
    expect(test.identity.accounts.find((row) => row.email === "existente@silabos.test")).toMatchObject({ idNumber: "3001234560" })
  })

  it("requires names and surnames written with letters", async () => {
    const test = coordination()
    const file = await xlsx([
      TEACHERS,
      ["", "Uno Dos", "3001234511", "sin.nombres@silabos.test"],
      ["Ana", "", "3001234529", "sin.apellidos@silabos.test"],
      ["Ana2", "Uno", "3001234537", "con.numero@silabos.test"],
      ["María José", "De la Cruz-O'Neil", "3001234545", "compuesto@silabos.test"],
      ["Ana", "Uno", "3001234552", "un.nombre.un.apellido@silabos.test"],
      ["A".repeat(91), "Uno Dos", "1710034107", "largo@silabos.test"],
    ])
    const body = await json(await teachers(test, file, { confirm: "1" }))
    expect(body).toMatchObject({ valid: false, created: 0 })
    expect(errorsOf(body)).toEqual([
      ["Los nombres son obligatorios."],
      ["Los apellidos son obligatorios."],
      ["Los nombres solo admiten letras, espacios, apóstrofo y guion."],
      [],
      [],
      ["Los nombres admiten hasta 90 caracteres."],
    ])
    expect(emails(test)).not.toContain("compuesto@silabos.test")
  })

  it("flags accounts that cannot join instead of failing the whole file", async () => {
    const test = coordination()
    test.identity.accounts.push(
      account({ id: "01a1c5bc-4444-7000-8000-000000000001", email: "inactivo@silabos.test", active: false }),
      account({ id: "01a1c5bc-4444-7000-8000-000000000002", email: "admin@silabos.test" }),
      account({ id: "01a1c5bc-4444-7000-8000-000000000003", email: "docente@silabos.test" }),
    )
    test.identity.grants.push(
      grant({ id: "01a1c5bc-4444-7000-8000-0000000000a2", userId: "01a1c5bc-4444-7000-8000-000000000002", role: "administrador", careerId: null }),
      grant({ id: "01a1c5bc-4444-7000-8000-0000000000a3", userId: "01a1c5bc-4444-7000-8000-000000000003", role: "docente", careerId: OTHER_CAREER }),
    )
    const file = await xlsx([
      TEACHERS,
      ["Ana Luz", "Uno Dos", "0102030491", "inactivo@silabos.test"],
      ["Ada Luz", "Uno Dos", "0102030459", "Admin@Silabos.test"],
      ["Eva Luz", "Uno Dos", "1710034115", "nuevo.docente@silabos.test"],
      ["Otra", "Carrera", "1710034123", "docente@silabos.test"],
    ])
    const body = await json(await teachers(test, file, { confirm: "1" }))
    expect(errorsOf(body)).toEqual([
      ["No se puede incorporar esta cuenta. Solicite a Administración que revise su acceso."],
      [],
      [],
      [],
    ])
    expect(emails(test)).not.toContain("nuevo.docente@silabos.test")
  })
})

describe("GET /api/v1/coordination/academic/teachers/import-template", () => {
  it("downloads the teachers template with names for the coordination", async () => {
    const response = await teacherImportTemplate(download("/api/v1/coordination/academic/teachers/import-template"), importDeps(coordination()))
    expect(response.headers.get("content-disposition")).toBe("attachment; filename=plantilla-docentes.xlsx")
    const sheet = (await readBook(Buffer.from(await response.arrayBuffer()))).getWorksheet("Datos")!
    expect(sheet.getCell("B1").value).toBe("Apellidos")
    expect(String(sheet.getCell("F2").value)).toContain("Todas las columnas son obligatorias")
    expect(await (await teacherImportTemplate(download("/api/v1/coordination/academic/teachers/import-template"), importDeps(harness()))).text()).toBe(FORBIDDEN)
  })
})

describe("teacher import through /api/v1/admin/careers/{career}/academic/teachers/import", () => {
  const path = (careerId: string) => `/api/v1/admin/careers/${careerId}/academic/teachers/import`

  it("imports teachers into the requested career for the administrator", async () => {
    const test = harness()
    const file = await xlsx([TEACHERS, ["Doc Ana", "Uno Mía", "3001234511", "doc.admin@silabos.test"]])
    expect(await json(await importTeachers(upload(path(OTHER_CAREER), file, { confirm: "1" }), importDeps(test), OTHER_CAREER))).toMatchObject({ valid: true, created: 1 })
    const created = test.identity.accounts.find((row) => row.email === "doc.admin@silabos.test")!
    expect(test.identity.grants.find((row) => row.userId === created.id)).toMatchObject({ role: "docente", careerId: OTHER_CAREER })
    expect((await teacherImportTemplate(download(`/api/v1/admin/careers/${OTHER_CAREER}/academic/teachers/import-template`), importDeps(test), OTHER_CAREER)).status).toBe(200)
  })

  it("refuses a coordinator who sends another career and creates nothing", async () => {
    const test = coordination()
    const file = await xlsx([TEACHERS, ["Doc Ana", "Uno Mía", "3001234529", "doc.otra@silabos.test"]])
    expect(await (await importTeachers(upload(path(OTHER_CAREER), file, { confirm: "1" }), importDeps(test), OTHER_CAREER)).text()).toBe(FORBIDDEN)
    expect(emails(test)).not.toContain("doc.otra@silabos.test")
  })
})
