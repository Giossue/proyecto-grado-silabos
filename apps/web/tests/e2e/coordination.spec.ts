import type { Page } from "@playwright/test"
import { expect, test } from "./support/fixtures"
import { writePdf } from "./support/files"
import { storageStateOf } from "./support/accounts"
import { expireInvitation, query } from "./support/db"
import { chooseFirstOption, chooseOption, lettersOnly, dragBetween, rowNamed, toast, uniqueCedula, uniqueSuffix } from "./support/ui"
import { removeTeacherParallel } from "./support/syllabus"

test.use({ storageState: storageStateOf("coordinator") })

async function saveCurriculum(page: Page): Promise<void> {
  const save = page.getByRole("button", { name: "Guardar cambios" })
  await expect(save).toBeEnabled()
  await save.click()
  await expect(toast(page, "Cambios de la malla guardados")).toBeVisible()
  await expect(save).toBeDisabled()
}

const requirementsOf = (code: string) =>
  query("select 1 from requisitos_asignatura r join asignaturas a on a.asignatura_id = r.asignatura_id where a.codigo_asignatura = $1", [code])

test.describe.serial("coordination", () => {
  const suffix = uniqueSuffix()
  const subjectName = `Materia E2E ${suffix}`

  test("coordinator edits the curriculum: subject, requirement, drag and layout", async ({ page, issues }) => {
    await page.goto("/coordinacion/malla")
    await page.getByRole("button", { name: "Editar malla" }).click()
    const canvas = page.getByRole("application")
    await canvas.getByRole("button", { name: "Agregar materia" }).last().click()
    const form = page.getByRole("dialog", { name: "Agregar materia" })
    await form.getByLabel("Código").fill(`E2E-${suffix}`)
    await form.getByLabel("Nombre").fill(subjectName)
    await form.getByRole("combobox", { name: /^Unidad de organización curricular/ }).click()
    await page.getByRole("option", { name: "Unidad básica" }).click()
    for (const [label, value] of [["ACD", "48"], ["APE", "32"], ["AA", "64"], ["CRED", "3"]]) {
      await form.getByLabel(new RegExp(`^${label}\\b`)).fill(value)
    }
    await expect(form.getByLabel(/^TOTAL\b/)).toHaveCount(0)
    await form.getByRole("button", { name: "Agregar materia" }).click()
    await expect(form).toBeHidden()
    const created = canvas.getByRole("article", { name: new RegExp(`${subjectName}$`) })
    await expect(created).toBeVisible()

    const node = (name: string) => canvas.getByRole("group").filter({ has: page.getByRole("article", { name: new RegExp(`: ${name}$`) }) })
    await dragBetween(
      page,
      node("Estructura de datos").getByRole("button", { name: "Conectar a la materia que requiere esta" }),
      node(subjectName).getByRole("button", { name: "Conectar el requisito de esta materia" }),
    )
    const requirementName = `Prerrequisito: Estructura de datos → ${subjectName}`
    const edge = canvas.getByRole("group", { name: requirementName })
    await expect(edge).toHaveAccessibleName(`${requirementName} (sin guardar)`)
    expect(await requirementsOf(`E2E-${suffix}`)).toHaveLength(0)
    await saveCurriculum(page)
    await expect(edge).toHaveAccessibleName(requirementName)
    await expect.poll(async () => (await requirementsOf(`E2E-${suffix}`)).length).toBe(1)

    const neighbour = canvas.getByRole("article", { name: "SW-IC8-039: Calidad de software" })
    const before = await canvas.getByRole("article").evaluateAll((articles) => articles.map((article) => article.getAttribute("aria-label")))
    await dragBetween(page, created, neighbour)
    const layout = page.waitForResponse((response) => /subject-layout$/.test(response.url()) && response.ok())
    await saveCurriculum(page)
    await layout
    await expect
      .poll(async () => canvas.getByRole("article").evaluateAll((articles) => articles.map((article) => article.getAttribute("aria-label"))))
      .not.toEqual(before)
    await dragBetween(page, created, neighbour)
    const restored = page.waitForResponse((response) => /subject-layout$/.test(response.url()) && response.ok())
    await saveCurriculum(page)
    await restored

    await created.scrollIntoViewIfNeeded()
    const nearTarget = await edge.locator(".react-flow__edge-interaction").evaluate((path: SVGPathElement) => {
      const point = path.getPointAtLength(Math.max(0, path.getTotalLength() - 30))
      const matrix = path.getScreenCTM()!
      return { x: point.x * matrix.a + point.y * matrix.c + matrix.e, y: point.x * matrix.b + point.y * matrix.d + matrix.f }
    })
    await page.mouse.click(nearTarget.x, nearTarget.y)
    const requirement = page.getByRole("dialog", { name: "Prerrequisito" })
    await requirement.getByRole("button").filter({ hasText: /Quitar|Eliminar/ }).click()
    await expect(edge).toHaveCount(0)
    await expect.poll(async () => (await requirementsOf(`E2E-${suffix}`)).length).toBe(0)

    const removeSubject = async (article: import("@playwright/test").Locator) => {
      await article.scrollIntoViewIfNeeded()
      const name = ((await article.getAttribute("aria-label")) ?? "").replace(/^[^:]+: /, "")
      await article.getByRole("button", { name: `Acciones para ${name}` }).click()
      await expect(page.getByRole("menuitem", { name: "Eliminar" })).toBeVisible()
      await page.keyboard.press("ArrowUp")
      await expect(page.getByRole("menuitem", { name: "Eliminar" })).toBeFocused()
      await page.keyboard.press("Enter")
      const deleted = page.waitForResponse((response) => response.request().method() === "DELETE" && /\/subjects\/[^/]+$/.test(response.url()))
      await page.getByRole("dialog", { name: "Eliminar materia" }).getByRole("button", { name: "Eliminar materia" }).click()
      expect((await deleted).status()).toBe(200)
    }
    await removeSubject(created)
    await expect(created).toHaveCount(0)
    expect(await query("select 1 from asignaturas where codigo_asignatura = $1", [`E2E-${suffix}`])).toHaveLength(0)
    for (const leftover of await query<{ code: string }>("select codigo_asignatura as code from asignaturas where nombre_asignatura like 'Materia E2E %'")) {
      await removeSubject(canvas.getByRole("article", { name: new RegExp(`^${leftover.code}: `) }))
    }
    issues.expectClean()
  })

  test("coordinator creates a career teacher, resends the activation and deactivates them", async ({ page, issues }) => {
    const surname = `DOCENTE ${lettersOnly(suffix)}`
    const email = `docente.e2e.${suffix.toLowerCase()}@ueb.edu.ec`
    await page.goto("/coordinacion/docentes")
    await page.getByRole("button", { name: "Crear docente" }).click()
    const create = page.getByRole("dialog", { name: "Crear docente" })
    await create.getByRole("textbox", { name: "Nombres (obligatorio)" }).fill("PRUEBA ETOE")
    await create.getByRole("textbox", { name: "Apellidos (obligatorio)" }).fill(surname)
    await create.getByRole("textbox", { name: "Correo institucional (obligatorio)" }).fill(email)
    await create.getByRole("textbox", { name: "Cédula (obligatorio)" }).fill(uniqueCedula())
    await create.getByRole("button", { name: "Crear docente" }).click()
    await expect(create).toBeHidden()
    const row = rowNamed(page, `PRUEBA ETOE ${surname}`, "button")
    await expect(row).toContainText(email)

    await expireInvitation(email)
    await page.reload()
    await row.getByRole("button", { name: `PRUEBA ETOE ${surname}`, exact: true }).click()
    const detail = page.getByRole("dialog", { name: "Docente" })
    const resent = page.waitForResponse((response) => /\/resend-activation$/.test(response.url()))
    await detail.getByRole("button", { name: "Reenviar invitación" }).click()
    expect((await resent).status()).toBe(200)
    await expect(toast(page)).toBeVisible()

    // Deactivated teachers stay listed, so only the ones still active are left to deactivate.
    const testRows = rowNamed(page, /^PRUEBA ETOE DOCENTE /, "button").filter({ hasNotText: "Inactivo" })
    while ((await testRows.count()) > 0) {
      const target = testRows.first()
      await target.getByRole("button", { name: /^PRUEBA ETOE DOCENTE / }).click()
      const dialog = page.getByRole("dialog", { name: "Docente" })
      await dialog.getByRole("button", { name: "Desactivar" }).click()
      const confirmation = page.getByRole("dialog").filter({ hasNot: page.getByRole("heading", { name: "Docente", exact: true }) }).last()
      const removed = page.waitForResponse((response) => response.request().method() === "DELETE" && /teachers/.test(response.url()))
      await confirmation.getByRole("button", { name: "Desactivar" }).last().click()
      expect((await removed).status()).toBe(200)
      await expect(page.getByRole("dialog")).toHaveCount(0)
    }
    await expect(row).toContainText("Inactivo")

    await row.getByRole("button", { name: `PRUEBA ETOE ${surname}`, exact: true }).click()
    const reactivated = page.waitForResponse((response) => /\/reactivate$/.test(response.url()))
    await detail.getByRole("button", { name: "Reactivar" }).click()
    expect((await reactivated).status()).toBe(200)
    await expect(row).not.toContainText("Inactivo")

    // Left deactivated, so the test teacher cannot be assigned to anything afterwards.
    await row.getByRole("button", { name: `PRUEBA ETOE ${surname}`, exact: true }).click()
    await detail.getByRole("button", { name: "Desactivar" }).click()
    await page.getByRole("dialog").last().getByRole("button", { name: "Desactivar" }).click()
    await expect(row).toContainText("Inactivo")
    issues.expectClean()
  })

  test("coordinator adds, edits and deletes options in the career project bank", async ({ page, issues }) => {
    const group = `Grupo E2E ${suffix}`
    const option = `Opción E2E ${suffix}`
    const another = `Otra opción E2E ${suffix}`
    const stored = () =>
      query<{ name: string; options: string[]; targets: string[] }>(
        "select nombre_opcion as name, textos_opcion as options, destinos_opcion as targets from opciones_banco_carrera where nombre_opcion = $1",
        [group],
      )
    await page.goto("/coordinacion/proyecto-carrera/banco-de-opciones")
    const card = page.locator("[data-option-entry]").filter({ has: page.getByRole("heading", { name: group, exact: true }) })

    await page.getByRole("button", { name: "Nuevo grupo" }).first().click()
    const create = page.getByRole("dialog", { name: "Nuevo grupo" })
    await create.getByRole("textbox", { name: "Nombre del grupo" }).fill(group)
    await create.getByRole("textbox", { name: "Nueva opción" }).fill(option)
    await create.getByRole("textbox", { name: "Nueva opción" }).press("Enter")
    await create.getByRole("button", { name: "Siguiente" }).click()
    await create.getByRole("checkbox", { name: "Objetivo General" }).click()
    await create.getByRole("button", { name: "Siguiente" }).click()
    await create.getByRole("button", { name: "Crear grupo" }).click()
    await expect(create).toBeHidden()
    await expect(toast(page, "Opciones agregadas")).toBeVisible()
    await expect(card).toContainText("1 opción")
    const [created] = await stored()
    expect(created!.options).toEqual([option])
    expect(created!.targets).toHaveLength(1)

    await card.getByRole("button", { name: `Editar ${group}`, exact: true }).click()
    const edit = page.getByRole("dialog", { name: "Editar grupo" })
    await expect(edit.getByRole("list", { name: "Opciones del grupo" })).toContainText(option)
    await edit.getByRole("textbox", { name: "Nueva opción" }).fill(another)
    await edit.getByRole("textbox", { name: "Nueva opción" }).press("Enter")
    await edit.getByRole("button", { name: "Siguiente" }).click()
    await edit.getByRole("button", { name: "Siguiente" }).click()
    await edit.getByRole("button", { name: "Guardar", exact: true }).click()
    await expect(edit).toBeHidden()
    await expect(toast(page, "Opciones guardadas")).toBeVisible()
    await expect(card).toContainText("2 opciones")
    expect((await stored())[0]!.options).toEqual([option, another])

    await card.getByRole("button", { name: `Editar ${group}`, exact: true }).click()
    await edit.getByRole("button", { name: "Eliminar grupo" }).click()
    const removal = page.getByRole("dialog", { name: "¿Eliminar este grupo?" })
    await removal.getByRole("button", { name: "Eliminar", exact: true }).click()
    await expect(removal).toBeHidden()
    await expect(toast(page, "Opciones eliminadas")).toBeVisible()
    await expect(card).toHaveCount(0)
    expect(await stored()).toHaveLength(0)
    issues.expectClean()
  })

  test("coordinator creates, edits and reassigns a parallel", async ({ page, issues }) => {
    await page.goto("/coordinacion/materias-asignaciones")
    await page.getByRole("cell", { name: "Álgebra lineal", exact: true }).click()
    const dialog = page.getByRole("dialog", { name: "Paralelos y docentes de la materia" })
    await dialog.getByRole("button", { name: "Agregar paralelo" }).click()
    const code = await chooseFirstOption(page, dialog.getByRole("combobox", { name: "Código del nuevo paralelo" }))
    await chooseOption(page, dialog.getByRole("combobox", { name: "Jornada del nuevo paralelo" }), "Vespertina")
    await chooseOption(page, dialog.getByRole("combobox", { name: "Docente del nuevo paralelo" }), "JUAN CARLOS GAIBOR NARANJO")
    await dialog.getByRole("button", { name: "Guardar nuevo paralelo" }).click()
    const created = dialog.getByRole("row").filter({ has: page.getByRole("cell", { name: code, exact: true }) })
    await expect(created).toContainText("Vespertina")

    await dialog.getByRole("button", { name: `Editar paralelo ${code}` }).click()
    await chooseOption(page, dialog.getByRole("combobox", { name: `Jornada del paralelo ${code}` }), "Nocturna")
    await chooseOption(page, dialog.getByRole("combobox", { name: `Docente del paralelo ${code}` }), "Ana Torres Vega")
    await dialog.getByRole("button", { name: `Guardar paralelo ${code}` }).click()
    await expect(created).toContainText("Nocturna")
    await expect(created).toContainText("Ana Torres Vega", { ignoreCase: true })

    await dialog.getByRole("button", { name: `Editar paralelo ${code}` }).click()
    await chooseOption(page, dialog.getByRole("combobox", { name: `Docente del paralelo ${code}` }), "JUAN CARLOS GAIBOR NARANJO")
    await dialog.getByRole("button", { name: `Guardar paralelo ${code}` }).click()
    await expect(created).toContainText("Juan Carlos Gaibor Naranjo", { ignoreCase: true })
    await dialog.getByRole("button", { name: "Cerrar" }).last().click()
    await expect(rowNamed(page, "Álgebra lineal", "button")).toContainText(code)
    await removeTeacherParallel(page, "Álgebra lineal", code)
    issues.expectClean()
  })

  test("coordinator uploads a required support document, replaces it, opens it and deletes it, without touching the institutional ones", async ({ page, issues }, testInfo) => {
    const first = writePdf(testInfo.outputDir, "guia.pdf", "Guia de habilidades E2E")
    const second = writePdf(testInfo.outputDir, "guia-nueva.pdf", "Guia nueva E2E")
    await page.goto("/coordinacion/proyecto-carrera/documentos-apoyo")
    const list = page.getByRole("list", { name: "Documentos de apoyo" })
    const entry = list.getByRole("listitem").filter({ hasText: "Habilidades blandas" })
    const menu = entry.getByRole("button", { name: "Acciones para Habilidades blandas" })
    const choose = async (action: string): Promise<void> => {
      await menu.click()
      await page.getByRole("menuitem", { name: action }).click()
    }
    await entry.locator('input[type="file"]').setInputFiles(first)
    await expect(entry).toContainText("guia.pdf")
    await choose("Actualizar")
    await expect(entry.getByRole("button", { name: "Cargar archivo PDF de Habilidades blandas" })).toBeFocused()
    await entry.locator('input[type="file"]').setInputFiles(second)
    await expect(entry).toContainText("guia-nueva.pdf")

    const popup = page.waitForEvent("popup")
    await entry.getByRole("button", { name: "Ver Habilidades blandas" }).click()
    await expect.poll(async () => (await popup).url()).toMatch(/visor-pdf/)
    await (await popup).close()

    const institutional = list.getByRole("listitem").filter({ hasText: "Institucional" })
    await expect(institutional.getByRole("button", { name: /^Acciones para/ })).toHaveCount(0)
    await expect(institutional.locator('input[type="file"]')).toHaveCount(0)

    const dialog = page.getByRole("dialog", { name: "Eliminar el archivo de «Habilidades blandas»" })
    await choose("Eliminar")
    await dialog.getByRole("button", { name: "Cancelar" }).click()
    await expect(menu).toBeFocused()
    await choose("Eliminar")
    await dialog.getByRole("button", { name: "Eliminar", exact: true }).click()
    await expect(dialog).toBeHidden()
    await expect(entry).toContainText("Requerido")
    issues.expectClean()
  })
})
