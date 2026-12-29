// @vitest-environment node
import { createHash } from "node:crypto"
import { describe, expect, it } from "vitest"
import { destroyManagedUser, removeManagedUserRole, resendManagedUserActivation, storeManagedUser, updateManagedUser } from "./accountWrites"
import { account, ACTOR, ACTOR_ROLE, CAREER, FORBIDDEN, grant, harness, jsonRequest, NOW, OTHER_CAREER, SESSION_ID } from "./testing"

const MISSING_RECORD = JSON.stringify({ message: "No se encontró el registro." })

const TEACHER = "01a1c5bc-1111-7000-8000-000000000001"
const TEACHER_ROLE = "01a1c5bc-1111-7000-8000-0000000000a1"
const COORDINATOR = "01a1c5bc-1111-7000-8000-000000000002"
const COORDINATOR_ROLE = "01a1c5bc-1111-7000-8000-0000000000a2"
const PENDING = "01a1c5bc-1111-7000-8000-000000000003"
const TOKEN_HASH = createHash("sha256").update("a".repeat(64)).digest("hex")

function seeded() {
  const test = harness()
  const { identity } = test
  identity.accounts.push(
    account({ id: TEACHER, name: "DOCENTE DEMO", email: "docente@silabos.test" }),
    account({ id: COORDINATOR, name: "COORDINADOR DEMO", email: "coordinador@silabos.test" }),
    account({ id: PENDING, name: "PENDIENTE DEMO", email: "pendiente@silabos.test", verified: false }),
  )
  identity.grants.push(
    grant({ id: TEACHER_ROLE, userId: TEACHER, role: "docente", careerId: CAREER }),
    grant({ id: COORDINATOR_ROLE, userId: COORDINATOR, role: "coordinador", careerId: CAREER }),
    grant({ id: "01a1c5bc-1111-7000-8000-0000000000a3", userId: PENDING, role: "docente", careerId: CAREER }),
  )
  identity.sessions.push({ id: "teacher-session", userId: TEACHER }, { id: "coordinator-session", userId: COORDINATOR })
  return test
}

const identityOf = (id: string, test: ReturnType<typeof harness>) => {
  const row = test.identity.accounts.find((candidate) => candidate.id === id)
  return { nombre: row?.name, correo_electronico: row?.email }
}

const activeRoles = (test: ReturnType<typeof harness>, userId: string) => test.identity.grants.filter((row) => row.userId === userId && row.active).map((row) => row.role)

const update = (test: ReturnType<typeof harness>, id: string, body: unknown) => updateManagedUser(jsonRequest(`/api/v1/admin/users/${id}`, "PATCH", body), id, test.deps)

describe("POST /api/v1/admin/users", () => {
  const create = (test: ReturnType<typeof harness>, body: unknown) => storeManagedUser(jsonRequest("/api/v1/admin/users", "POST", body), test.deps)

  const withCedula = (cedula: unknown) => ({ nombres: "Nueva Luz", apellidos: "Docente Prueba", correo_electronico: "luz@silabos.test", cedula, role_code: "docente", career_id: CAREER })

  it("stores the cédula of the new account without spaces", async () => {
    const test = seeded()
    expect((await create(test, withCedula(" 0102030400 "))).status).toBe(201)
    expect(test.identity.accounts.at(-1)).toMatchObject({ email: "luz@silabos.test", idNumber: "0102030400" })
  })

  it.each([null, "", "  ", undefined])("requires the cédula when it is %j and creates nothing", async (cedula) => {
    const test = seeded()
    const response = await create(test, withCedula(cedula))
    expect(response.status).toBe(422)
    expect(await response.json()).toMatchObject({ errors: { cedula: ["El campo cédula es obligatorio."] } })
    expect(test.identity.accounts.some((row) => row.email === "luz@silabos.test")).toBe(false)
  })

  it("requires the cédula even when the request does not have the field", async () => {
    const test = seeded()
    const response = await create(test, { nombres: "Nueva Luz", apellidos: "Docente Prueba", correo_electronico: "luz@silabos.test", role_code: "docente", career_id: CAREER })
    expect(response.status).toBe(422)
    expect(await response.json()).toMatchObject({ errors: { cedula: ["El campo cédula es obligatorio."] } })
  })

  it("rejects a cédula that is not valid", async () => {
    const test = seeded()
    const response = await create(test, withCedula("0102030406"))
    expect(response.status).toBe(422)
    expect(await response.json()).toMatchObject({ errors: { cedula: ["La cédula no es válida: escriba los 10 dígitos."] } })
    expect(test.identity.accounts.some((row) => row.email === "luz@silabos.test")).toBe(false)
  })

  it("rejects a cédula that already belongs to another account", async () => {
    const test = seeded()
    Object.assign(test.identity.accounts.find((row) => row.id === TEACHER)!, { idNumber: "0102030400" })
    const response = await create(test, withCedula("0102030400"))
    expect(response.status).toBe(422)
    expect(await response.json()).toMatchObject({ errors: { cedula: ["Ya existe una cuenta con esta cédula."] } })
  })

  it("creates the account with its scoped role and queues the activation mail after commit", async () => {
    const test = seeded()
    const response = await create(test, {
      nombres: "Nueva  Luz",
      apellidos: "Docente Prueba",
      correo_electronico: "Nueva.Docente@silabos.test",
      cedula: "0102030400",
      role_code: "docente",
      career_id: CAREER,
    })
    const created = test.identity.accounts.at(-1)
    expect(response.status).toBe(201)
    expect(await response.text()).toBe(
      `{"message":"Cuenta creada con su rol inicial.","user":{"id":"${created?.id}","nombre":"Nueva Luz Docente Prueba","correo_electronico":"nueva.docente@silabos.test"}}`,
    )
    expect(created).toMatchObject({ name: "Nueva Luz Docente Prueba", email: "nueva.docente@silabos.test", active: true, verified: false, passwordHash: "hashed:64" })
    expect(test.identity.grants.at(-1)).toMatchObject({ userId: created?.id, role: "docente", careerId: CAREER, active: true })
    expect(test.identity.invitations).toEqual([
      { userId: created?.id, hash: TOKEN_HASH, expiresAt: NOW + 7 * 86400, issuerId: ACTOR, createdAt: NOW, usedAt: null, invalidatedAt: null },
    ])
    expect(test.identity.mails).toEqual([
      {
        mailable: "activation",
        to: "nueva.docente@silabos.test",
        data: { name: "Nueva Luz Docente Prueba", roleName: "Docente", activationUrl: `http://localhost:3000/activar-cuenta?token=${"a".repeat(64)}`, careerName: "Software" },
      },
    ])
  })

  it("requires an active career for a scoped role and writes nothing", async () => {
    const test = seeded()
    const response = await create(test, { nombres: "Docente Luz", apellidos: "Carrera Prueba", correo_electronico: "sin.carrera@silabos.test", cedula: "0102030400", role_code: "docente" })
    expect(response.status).toBe(422)
    expect(await response.json()).toEqual({ message: "Seleccione la carrera que limita este rol.", errors: { career_id: ["Seleccione la carrera que limita este rol."] } })
    expect(test.identity.accounts).toHaveLength(4)
  })

  it("un correo que ya existe se reconoce aunque se escriba en mayúsculas, al crear y al editar", async () => {
    const test = seeded()
    const created = await create(test, { nombres: "Ana", apellidos: "Paz", correo_electronico: "DOCENTE@Silabos.TEST", cedula: "0102030400", role_code: "bibliotecario" })
    expect([created.status, (await created.json()).errors]).toEqual([422, { correo_electronico: ["Ya existe una cuenta con este correo."] }])
    const edited = await update(test, PENDING, { nombre: "Pendiente Demo", correo_electronico: "DOCENTE@Silabos.TEST" })
    expect([edited.status, (await edited.json()).errors]).toEqual([422, { correo_electronico: ["Ya existe otra cuenta con este correo."] }])
  })

  it("reports the name columns, the repeated email and the forbidden fields like Laravel", async () => {
    const test = seeded()
    const response = await create(test, { nombres: "Ana2", apellidos: "", correo_electronico: "docente@silabos.test", cedula: "0102030400", role_code: "rector", nombre: "X", faculty_id: "f" })
    expect(await response.json()).toEqual({
      message: "Los nombres solo admiten letras, espacios, apóstrofo y guion. (y 6 errores más)",
      errors: {
        nombres: ["Los nombres solo admiten letras, espacios, apóstrofo y guion."],
        apellidos: ["Los apellidos son obligatorios."],
        nombre: ["El campo nombre está prohibido."],
        correo_electronico: ["Ya existe una cuenta con este correo."],
        role_code: ["El valor seleccionado en rol no es válido."],
        career_id: ["Seleccione la carrera que limita este rol."],
        faculty_id: ["El campo facultad está prohibido."],
      },
    })
  })

  it("accepts the addresses the RFC parser accepts, such as a quoted local part", async () => {
    const test = seeded()
    const response = await create(test, { nombres: "Ana", apellidos: "Paz", correo_electronico: '"ana paz"@silabos.test', cedula: "0102030400", role_code: "bibliotecario" })
    expect(response.status).toBe(201)
  })

  it("is forbidden without the administrator role", async () => {
    const test = harness({ role: "coordinador", careerId: CAREER })
    const response = await create(test, { nombres: "Ana", apellidos: "Paz", correo_electronico: "ana@silabos.test", cedula: "0102030400", role_code: "docente", career_id: CAREER })
    expect(response.status).toBe(403)
    expect(await response.text()).toBe(FORBIDDEN)
  })
})

describe("PATCH /api/v1/admin/users/{user}", () => {
  it("sets and changes the cédula of an account but does not clear it", async () => {
    const test = seeded()
    const row = test.identity.accounts.find((candidate) => candidate.id === TEACHER)!
    expect((await update(test, TEACHER, { ...identityOf(TEACHER, test), cedula: "0102030400" })).status).toBe(200)
    expect(row.idNumber).toBe("0102030400")
    expect((await update(test, TEACHER, { ...identityOf(TEACHER, test), cedula: "1710034065" })).status).toBe(200)
    expect(row.idNumber).toBe("1710034065")
    const cleared = await update(test, TEACHER, { ...identityOf(TEACHER, test), cedula: "" })
    expect(cleared.status).toBe(422)
    expect(await cleared.json()).toMatchObject({ errors: { cedula: ["El campo cédula es obligatorio."] } })
    expect(row.idNumber).toBe("1710034065")
  })

  it("keeps the cédula when the request does not mention it", async () => {
    const test = seeded()
    const row = test.identity.accounts.find((candidate) => candidate.id === TEACHER)!
    Object.assign(row, { idNumber: "0102030400" })
    expect((await update(test, TEACHER, identityOf(TEACHER, test))).status).toBe(200)
    expect(row.idNumber).toBe("0102030400")
  })

  it("lets the account keep its own cédula but not take another account's", async () => {
    const test = seeded()
    Object.assign(test.identity.accounts.find((candidate) => candidate.id === TEACHER)!, { idNumber: "0102030400" })
    Object.assign(test.identity.accounts.find((candidate) => candidate.id === COORDINATOR)!, { idNumber: "1710034065" })
    expect((await update(test, TEACHER, { ...identityOf(TEACHER, test), cedula: "0102030400" })).status).toBe(200)
    expect((await update(test, TEACHER, { ...identityOf(TEACHER, test), cedula: "1710034065" })).status).toBe(422)
  })

  it("edits the identity and deactivates the account in one save", async () => {
    const test = seeded()
    test.identity.parallels.push({ id: "p-1", grantId: TEACHER_ROLE, active: true })
    const response = await update(test, TEACHER, { nombre: "Ana María Pérez Gómez", correo_electronico: "docente@silabos.test", active: false })
    expect(await response.text()).toBe('{"message":"Cuenta actualizada."}')
    expect(test.identity.accounts.find((row) => row.id === TEACHER)).toMatchObject({ name: "Ana María Pérez Gómez", active: false })
    expect(test.identity.sessions.map((row) => row.userId)).not.toContain(TEACHER)
    expect(test.identity.parallels[0].active).toBe(false)
  })

  it("keeps the email of an activated account", async () => {
    const test = seeded()
    const response = await update(test, TEACHER, { nombre: "Ana María Pérez Gómez", correo_electronico: "otra.persona@silabos.test", active: true })
    expect(response.status).toBe(422)
    expect(Object.keys((await response.json()).errors)).toEqual(["correo_electronico"])
    expect(test.identity.accounts.find((row) => row.id === TEACHER)?.name).toBe("DOCENTE DEMO")
  })

  it("adds a role in the same save and keeps the previous one", async () => {
    const test = seeded()
    await update(test, COORDINATOR, { ...identityOf(COORDINATOR, test), active: true, role_code: "docente", career_id: CAREER })
    expect(test.identity.grants.filter((row) => row.userId === COORDINATOR && row.active).map((row) => row.role)).toEqual(["coordinador", "docente"])
  })

  it("changes nothing else when only the identity changes", async () => {
    const test = seeded()
    await update(test, TEACHER, { nombre: "Luisa Fernanda Mora Díaz", correo_electronico: "docente@silabos.test", active: true })
    expect(test.identity.accounts.find((row) => row.id === TEACHER)).toMatchObject({ name: "Luisa Fernanda Mora Díaz", email: "docente@silabos.test", active: true })
    expect(test.identity.grants.filter((row) => row.userId === TEACHER && row.active).map((row) => row.role)).toEqual(["docente"])
    expect(test.identity.sessions.map((row) => row.userId)).toContain(TEACHER)
    expect(test.identity.mails).toEqual([])
  })

  it("lets the own account correct its identity and add roles, never deactivate itself", async () => {
    const test = seeded()
    expect((await update(test, ACTOR, { nombre: "Carlos Andrés Ruiz Vega", correo_electronico: "admin@silabos.test" })).status).toBe(200)
    expect(await (await update(test, ACTOR, { nombre: "Carlos Andrés Ruiz Vega", correo_electronico: "admin@silabos.test", active: false })).text()).toBe(FORBIDDEN)
    expect(await (await update(test, ACTOR, { nombre: "Carlos Andrés Ruiz Vega", correo_electronico: "admin@silabos.test", role_code: "bibliotecario", active: false })).text()).toBe(FORBIDDEN)
    expect(activeRoles(test, ACTOR)).toEqual(["administrador"])
    expect((await update(test, ACTOR, { nombre: "Carlos Andrés Ruiz Vega", correo_electronico: "admin@silabos.test", role_code: "bibliotecario" })).status).toBe(200)
    expect(activeRoles(test, ACTOR)).toEqual(["administrador", "bibliotecario"])
  })

  it("is forbidden for a coordinator", async () => {
    const test = harness({ role: "coordinador", careerId: CAREER })
    test.identity.accounts.push(account({ id: TEACHER }))
    expect((await update(test, TEACHER, { nombre: "Intento", correo_electronico: "intento@silabos.test" })).status).toBe(403)
  })

  it("requires the career of a scoped role with the default required_unless message", async () => {
    const test = seeded()
    const response = await update(test, TEACHER, { ...identityOf(TEACHER, test), active: true, role_code: "docente" })
    expect((await response.json()).errors).toEqual({ career_id: ["El campo carrera es obligatorio a menos que rol esté en administrador, bibliotecario."] })
  })

  it("asks to confirm a coordinator replacement and then replaces it", async () => {
    const test = seeded()
    const asked = await update(test, TEACHER, { ...identityOf(TEACHER, test), role_code: "coordinador", career_id: CAREER })
    expect((await asked.json()).errors).toEqual({ replace_coordinator: ["La carrera ya tiene como coordinador a COORDINADOR DEMO."] })
    expect(test.identity.grants.find((row) => row.id === COORDINATOR_ROLE)?.active).toBe(true)
    await update(test, TEACHER, { ...identityOf(TEACHER, test), role_code: "coordinador", career_id: CAREER, replace_coordinator: true })
    expect(test.identity.grants.find((row) => row.id === COORDINATOR_ROLE)?.active).toBe(false)
    expect(test.identity.grants.filter((row) => row.userId === TEACHER && row.active).map((row) => [row.role, row.careerId])).toEqual([
      ["docente", CAREER],
      ["coordinador", CAREER],
    ])
  })

  it("replaces the coordinator without touching what the previous one approved", async () => {
    const test = seeded()
    const response = await update(test, TEACHER, { ...identityOf(TEACHER, test), role_code: "coordinador", career_id: CAREER, replace_coordinator: true })
    expect(response.status).toBe(200)
    expect(test.identity.grants.find((row) => row.id === COORDINATOR_ROLE)?.active).toBe(false)
    expect(test.identity.grants.filter((row) => row.active && row.role === "coordinador" && row.careerId === CAREER).map((row) => row.userId)).toEqual([TEACHER])
  })

  it("lets one account hold every role at once, in any order", async () => {
    const test = seeded()
    for (const role of [{ role_code: "bibliotecario" }, { role_code: "administrador" }, { role_code: "coordinador", career_id: OTHER_CAREER }]) {
      expect((await update(test, TEACHER, { ...identityOf(TEACHER, test), ...role })).status).toBe(200)
    }
    expect(activeRoles(test, TEACHER)).toEqual(["docente", "bibliotecario", "administrador", "coordinador"])
  })

  it("does not deactivate the last administrator nor a teacher with syllabi in progress", async () => {
    const test = seeded()
    test.identity.accounts.push(account({ id: "01a1c5bc-1111-7000-8000-000000000009", name: "OTRA ADMIN" }))
    test.identity.grants.push(grant({ id: "01a1c5bc-1111-7000-8000-0000000000a9", userId: "01a1c5bc-1111-7000-8000-000000000009", role: "administrador", careerId: null }))
    test.identity.grants.find((row) => row.id === ACTOR_ROLE)!.active = false
    const last = await update(test, "01a1c5bc-1111-7000-8000-000000000009", { nombre: "Otra Admin", correo_electronico: "01a1c5bc@silabos.test", active: false })
    test.identity.grants.find((row) => row.id === ACTOR_ROLE)!.active = true
    expect((await last.json()).errors).toEqual({ active: ["Es la única cuenta de administración activa. Nombre otra antes de desactivarla."] })
    test.identity.inProgress[TEACHER] = [
      { careerLabel: "Software", total: 2 },
      { careerLabel: "Derecho", total: 1 },
    ]
    const busy = await update(test, TEACHER, { ...identityOf(TEACHER, test), active: false })
    expect((await busy.json()).errors).toEqual({
      active: ["Tiene sílabos en curso (2 en Software, 1 en Derecho). Coordinación debe asignar otro docente a sus paralelos antes de desactivar la cuenta."],
    })
    expect(test.identity.accounts.find((row) => row.id === TEACHER)?.active).toBe(true)
  })

  it("closes the coordinations of a deactivated account", async () => {
    const test = seeded()
    await update(test, COORDINATOR, { ...identityOf(COORDINATOR, test), active: false })
    expect(test.identity.grants.find((row) => row.id === COORDINATOR_ROLE)?.active).toBe(false)
    expect(test.identity.accounts.find((row) => row.id === COORDINATOR)?.active).toBe(false)
  })

  it("sends the access again to the corrected email of a pending account", async () => {
    const test = seeded()
    test.identity.invitations.push({ userId: PENDING, hash: "old", expiresAt: NOW + 100, issuerId: ACTOR, createdAt: NOW - 100, usedAt: null, invalidatedAt: null })
    await update(test, PENDING, { nombre: "Pendiente Demo", correo_electronico: "Corregido@Silabos.test" })
    expect(test.identity.invitations[0].invalidatedAt).toBe(NOW)
    expect(test.identity.invitations[1]).toMatchObject({ userId: PENDING, hash: TOKEN_HASH })
    expect(test.identity.mails.map((mail) => mail.to)).toEqual(["corregido@silabos.test"])
  })

  it("answers Laravel's model 404 for unknown or malformed ids", async () => {
    const test = seeded()
    for (const id of ["no-uuid", "01a1c5bc-1111-7000-8000-00000000ffff"]) {
      const response = await update(test, id, {})
      expect({ status: response.status, text: await response.text() }).toEqual({ status: 404, text: MISSING_RECORD })
    }
  })
})

describe("POST /api/v1/admin/users/{user}/resend-activation", () => {
  const resend = (test: ReturnType<typeof harness>, id: string) => resendManagedUserActivation(jsonRequest(`/api/v1/admin/users/${id}/resend-activation`, "POST", undefined), id, test.deps)

  it("sends a new invitation once the previous one expired", async () => {
    const test = seeded()
    test.identity.invitations.push({ userId: PENDING, hash: "old", expiresAt: NOW - 1, issuerId: ACTOR, createdAt: NOW - 100, usedAt: null, invalidatedAt: null })
    const response = await resend(test, PENDING)
    expect(await response.text()).toBe('{"message":"Invitación de activación enviada a pendiente@silabos.test."}')
    expect(response.headers.get("x-ratelimit-limit")).toBe("3")
    expect(response.headers.get("x-ratelimit-remaining")).toBe("2")
    expect(test.identity.mails).toHaveLength(1)
  })

  it("keeps a valid invitation and refuses an activated account", async () => {
    const test = seeded()
    test.identity.invitations.push({ userId: PENDING, hash: "old", expiresAt: NOW + 100, issuerId: ACTOR, createdAt: NOW - 100, usedAt: null, invalidatedAt: null })
    const still = await resend(test, PENDING)
    expect(await still.json()).toEqual({
      message: "La invitación sigue vigente; podrá reenviarla cuando venza.",
      errors: { user: ["La invitación sigue vigente; podrá reenviarla cuando venza."] },
    })
    expect((await resend(test, TEACHER)).status).toBe(403)
    expect(test.identity.mails).toEqual([])
  })

  it("limits the attempts like throttle:password-recovery", async () => {
    const test = seeded()
    for (let attempt = 0; attempt < 3; attempt += 1) await resend(test, TEACHER)
    const limited = await resend(test, TEACHER)
    expect(limited.status).toBe(429)
    expect(limited.headers.get("retry-after")).toBe("60")
  })
})

describe("DELETE /api/v1/admin/users/{user}", () => {
  const destroy = (test: ReturnType<typeof harness>, id: string) => destroyManagedUser(jsonRequest(`/api/v1/admin/users/${id}`, "DELETE", undefined), id, test.deps)

  it("deletes a pending account without activity and archives a used one", async () => {
    const test = seeded()
    test.identity.notifications.push({ userId: PENDING })
    expect(await (await destroy(test, PENDING)).text()).toBe('{"message":"Cuenta eliminada."}')
    expect(test.identity.accounts.some((row) => row.id === PENDING)).toBe(false)
    expect(test.identity.notifications).toEqual([])
    const other = seeded()
    other.identity.activity.push(PENDING)
    expect((await (await destroy(other, PENDING)).json()).errors).toEqual({ user: ["La cuenta ya tiene actividad registrada. Desactívela en lugar de eliminarla."] })
    expect((await destroy(other, TEACHER)).status).toBe(403)
  })
})

describe("DELETE /api/v1/admin/users/{user}/roles/{assignment}", () => {
  const remove = (test: ReturnType<typeof harness>, id: string, assignment: string) =>
    removeManagedUserRole(jsonRequest(`/api/v1/admin/users/${id}/roles/${assignment}`, "DELETE", undefined), id, assignment, test.deps)

  it("removes one role and its parallels, keeping the history and the open sessions", async () => {
    const test = seeded()
    test.identity.grants.push(grant({ id: "01a1c5bc-1111-7000-8000-0000000000b1", userId: COORDINATOR, role: "docente", careerId: OTHER_CAREER }))
    test.identity.parallels.push({ id: "p-9", grantId: "01a1c5bc-1111-7000-8000-0000000000b1", active: true })
    const response = await remove(test, COORDINATOR, "01a1c5bc-1111-7000-8000-0000000000b1")
    expect(await response.text()).toBe('{"message":"Rol retirado."}')
    expect(test.identity.grants.find((row) => row.id === "01a1c5bc-1111-7000-8000-0000000000b1")?.active).toBe(false)
    expect(test.identity.parallels.map((row) => [row.id, row.active])).toEqual([["p-9", false]])
    expect(test.identity.sessions.some((row) => row.userId === COORDINATOR)).toBe(true)
  })

  it("lets the administrator drop another own role without losing the session, never the administrator role", async () => {
    const test = seeded()
    const library = "01a1c5bc-1111-7000-8000-0000000000c1"
    test.identity.grants.push(grant({ id: library, userId: ACTOR, role: "bibliotecario", careerId: null }))
    expect((await (await remove(test, ACTOR, ACTOR_ROLE)).json()).errors).toEqual({
      role: ["No puede quitarse su propio rol de Administrador. Debe hacerlo otra cuenta de Administración."],
    })
    expect(activeRoles(test, ACTOR)).toEqual(["administrador", "bibliotecario"])
    expect((await remove(test, ACTOR, library)).status).toBe(200)
    expect(activeRoles(test, ACTOR)).toEqual(["administrador"])
    expect(test.identity.sessions.some((row) => row.id === SESSION_ID)).toBe(true)
  })

  it("does not let two administrators drop each other's role at the same moment", async () => {
    const test = seeded()
    const other = "01a1c5bc-1111-7000-8000-0000000000c2"
    test.identity.grants.push(grant({ id: other, userId: TEACHER, role: "administrador", careerId: null }))
    const run = test.deps.accounts.transaction.bind(test.deps.accounts)
    test.deps.accounts.transaction = (work) => {
      test.identity.grants.find((row) => row.id === ACTOR_ROLE)!.active = false
      return run(work)
    }
    expect((await (await remove(test, TEACHER, other)).json()).errors).toEqual({ role: ["Su cuenta ya no tiene el rol de Administrador."] })
    expect(test.identity.grants.find((row) => row.id === other)?.active).toBe(true)
  })

  it.each([
    ["disabling the account", (test: ReturnType<typeof seeded>) => update(test, TEACHER, { ...identityOf(TEACHER, test), active: false }), { active: ["Es la única cuenta de administración activa. Nombre otra antes de desactivarla."] }],
    ["dropping the role", (test: ReturnType<typeof seeded>) => remove(test, TEACHER, "01a1c5bc-1111-7000-8000-0000000000c3"), { role: ["Es la única cuenta de administración activa. Nombre otra antes de quitarle el rol."] }],
  ])("keeps one administrator when the other one disabled this account while %s waited its turn", async (_case, act, errors) => {
    const test = seeded()
    test.identity.grants.push(grant({ id: "01a1c5bc-1111-7000-8000-0000000000c3", userId: TEACHER, role: "administrador", careerId: null }))
    const run = test.deps.accounts.transaction.bind(test.deps.accounts)
    test.deps.accounts.transaction = (work) =>
      run((tx) =>
        work({
          ...tx,
          lockAdministrators: async () => {
            test.identity.accounts.find((row) => row.id === ACTOR)!.active = false
          },
        }),
      )
    expect((await (await act(test)).json()).errors).toEqual(errors)
    expect(test.identity.accounts.find((row) => row.id === TEACHER)?.active).toBe(true)
    expect(activeRoles(test, TEACHER)).toContain("administrador")
  })

  it("does not count an invited administrator who never activated the account", async () => {
    const test = seeded()
    const invited = "01a1c5bc-1111-7000-8000-00000000000d"
    test.identity.accounts.push(account({ id: invited, verified: false }))
    test.identity.grants.push(grant({ id: "01a1c5bc-1111-7000-8000-0000000000d1", userId: invited, role: "administrador", careerId: null }))
    test.identity.grants.push(grant({ id: "01a1c5bc-1111-7000-8000-0000000000d2", userId: TEACHER, role: "administrador", careerId: null }))
    test.identity.grants.find((row) => row.id === ACTOR_ROLE)!.active = false
    const response = await update(test, TEACHER, { ...identityOf(TEACHER, test), active: false })
    test.identity.grants.find((row) => row.id === ACTOR_ROLE)!.active = true
    expect((await response.json()).errors).toEqual({ active: ["Es la única cuenta de administración activa. Nombre otra antes de desactivarla."] })
  })

  it("refuses the only role, a role of another account and a non administrator", async () => {
    const test = seeded()
    expect((await (await remove(test, COORDINATOR, COORDINATOR_ROLE)).json()).errors).toEqual({
      role: ["Es el único rol de la cuenta. Deshabilite el acceso en lugar de quitarlo."],
    })
    const notFound = await remove(test, TEACHER, COORDINATOR_ROLE)
    expect(notFound.status).toBe(404)
    expect(await notFound.text()).toBe('{"message":""}')
    const coordinator = harness({ role: "coordinador", careerId: CAREER })
    coordinator.identity.accounts.push(account({ id: COORDINATOR }))
    coordinator.identity.grants.push(grant({ id: COORDINATOR_ROLE, userId: COORDINATOR, role: "coordinador" }))
    expect((await remove(coordinator, COORDINATOR, COORDINATOR_ROLE)).status).toBe(403)
  })
})

describe("the session of the caller", () => {
  it("is never rewritten: only its last activity moves", async () => {
    const test = seeded()
    const before = test.bridge.sessions.get(SESSION_ID)?.payload
    await updateManagedUser(jsonRequest(`/api/v1/admin/users/${TEACHER}`, "PATCH", { ...identityOf(TEACHER, test), active: false }), TEACHER, test.deps)
    expect(test.bridge.sessions.get(SESSION_ID)?.payload).toBe(before)
    expect(test.identity.sessions.some((row) => row.id === SESSION_ID)).toBe(true)
  })
})
