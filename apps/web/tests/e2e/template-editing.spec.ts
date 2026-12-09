import fs from "node:fs"
import type { Locator, Page } from "@playwright/test"
import { storageStateOf } from "./support/accounts"
import { query, snapshotDatabase, type DatabaseSnapshot } from "./support/db"
import { expect, test } from "./support/fixtures"
import { rowNamed, toast } from "./support/ui"

test.use({ storageState: storageStateOf("admin") })

type TemplateState = { definition: unknown; sections: unknown[]; fields: unknown[] }

async function templateState(): Promise<TemplateState> {
  const [template] = await query<{ definition: unknown }>("select definicion_plantilla as definition from plantilla_silabo")
  const sections = await query(
    `select clave_seccion_plantilla as key, titulo_seccion_plantilla as title, posicion_seccion_plantilla as position, orientacion_seccion_plantilla as orientation
       from secciones_plantilla where vigente_en_plantilla order by posicion_seccion_plantilla, clave_seccion_plantilla`,
  )
  const fields = await query(
    `select s.clave_seccion_plantilla as section, c.clave_campo_plantilla as key, c.titulo_campo_plantilla as label, c.posicion_campo_plantilla as position,
            d.quien_llena_definicion_campo as responsible, d.contenido_definicion_campo as content
       from campos_plantilla c
       join secciones_plantilla s on s.seccion_plantilla_id = c.seccion_plantilla_id
       join definiciones_campo d on d.campo_plantilla_id = c.campo_plantilla_id and d.vigente_en_plantilla
      where c.vigente_en_plantilla order by s.posicion_seccion_plantilla, c.posicion_campo_plantilla, c.clave_campo_plantilla`,
  )
  return { definition: template!.definition, sections, fields }
}

async function convocationState(): Promise<string | undefined> {
  const [row] = await query<{ state: string }>(
    "select estado_convocatoria_universidad as state from convocatorias_universidad where finalizada_en is null order by fecha_inicio desc limit 1",
  )
  return row?.state
}

async function convocationOption(page: Page, action: RegExp): Promise<void> {
  await page.goto("/admin/periodos")
  await rowNamed(page, /\S/, "button").first().getByRole("button").click()
  await page.getByRole("dialog", { name: /^Periodo académico / }).getByRole("button", { name: action }).click()
}

async function enterEditMode(page: Page): Promise<void> {
  await page.goto("/admin/plantilla")
  await page.getByRole("button", { name: "Editar", exact: true }).click()
  await expect(page.getByRole("dialog", { name: "Editar la plantilla" })).toHaveCount(0)
  await expect(page.getByRole("region", { name: "Constructor de la plantilla en tarjetas" })).toBeVisible()
}

async function openJsonDialog(page: Page): Promise<Locator> {
  await page.getByRole("group", { name: "Acciones de la plantilla" }).getByRole("button", { name: "Más", exact: true }).click()
  await page.getByRole("menuitem", { name: "Plantilla como JSON" }).click()
  const dialog = page.getByRole("dialog", { name: "Plantilla como JSON" })
  await expect(dialog.getByRole("textbox", { name: "JSON de la plantilla" })).not.toBeEmpty()
  return dialog
}

const actions = (page: Page): Locator => page.getByRole("group", { name: "Acciones de la plantilla" })

const sectionNamed = (page: Page, title: string): Locator =>
  page.locator("[data-form-section]").filter({ has: page.getByRole("region", { name: `Sección ${title}`, exact: true }) })

const sectionCard = (section: Locator, title: string): Locator => section.getByRole("region", { name: `Sección ${title}`, exact: true })

const cardNamed = (section: Locator, name: string): Locator => section.locator("[data-field-card]").filter({ has: section.page().getByRole("article", { name, exact: true }) })

const fieldNamesIn = (section: Locator): Promise<string[]> =>
  section.locator("[data-field-card] input[data-card-name]").evaluateAll((items) => items.map((item) => (item as HTMLInputElement).value))

async function addToSection(section: Locator, action: string): Promise<void> {
  await section.locator("[data-section-add]").click()
  await section.page().getByRole("menuitem", { name: action, exact: true }).click()
}

async function chooseInMore(scope: Locator, item: string): Promise<void> {
  await scope.getByRole("button", { name: "Más", exact: true }).click()
  await scope.page().getByRole("menuitem", { name: item, exact: true }).click()
}

async function sectionOrder(page: Page): Promise<string[]> {
  return page.locator("input[data-section-title]").evaluateAll((items) => items.map((item) => (item as HTMLInputElement).value))
}

async function pickDate(page: Page, trigger: string, date: Date): Promise<void> {
  await page.locator(`#${trigger}`).click()
  const month = new Intl.DateTimeFormat("es-EC", { month: "long", timeZone: "UTC" }).format(date)
  const target = page.getByRole("grid").last().getByRole("button", { name: new RegExp(`\\b${date.getUTCDate()} de ${month} de ${date.getUTCFullYear()}\\b`, "i") })
  for (let step = 0; step < 14 && !(await target.isVisible()); step += 1) await page.getByRole("button", { name: "Mes siguiente" }).click()
  await target.click()
  await expect(page.getByRole("grid")).toHaveCount(0)
}

test.describe.serial("template editing during a paused convocation", () => {
  let before: TemplateState
  let originalJson = ""
  let aiMessagesBefore = 0
  let safety: DatabaseSnapshot | null = null
  let failed = false

  test.beforeAll(async () => {
    safety = snapshotDatabase("before-template-editing")
    before = await templateState()
    const [count] = await query<{ total: string }>("select count(*) as total from mensajes_ia m join sesiones_ia s on s.sesion_ia_id = m.sesion_ia_id where s.plantilla_id is not null")
    aiMessagesBefore = Number(count!.total)
  })

  test.afterEach(() => {
    if (test.info().status !== test.info().expectedStatus) failed = true
  })

  test.afterAll(() => {
    if (failed) safety?.restore()
    else safety?.discard()
  })

  test("the editor stays locked while the convocation is open and unlocks once the admin pauses it", async ({ page, issues }) => {
    expect(await convocationState()).toBe("abierto")
    await page.goto("/admin/plantilla")
    await expect(page.getByRole("button", { name: "Editar", exact: true })).toBeDisabled()

    await convocationOption(page, /^Pausar/)
    await expect(rowNamed(page, /\S/, "button").first()).toContainText(/Pausad/)
    expect(await convocationState()).toBe("pausado")

    await page.goto("/admin/plantilla")
    await expect(page.getByRole("button", { name: "Editar", exact: true })).toBeEnabled()
    await expect(page.getByRole("button", { name: "¿Por qué?" })).toHaveCount(0)
    issues.expectClean()
  })

  test("admin builds sections and cards, formats text, designs a table, previews and saves", async ({ page, issues }, testInfo) => {
    await enterEditMode(page)

    const json = await openJsonDialog(page)
    const downloading = page.waitForEvent("download")
    await json.getByRole("button", { name: "Descargar" }).click()
    const download = await downloading
    expect(download.suggestedFilename()).toBe("plantilla-silabo.json")
    const exported = testInfo.outputPath("plantilla-silabo.json")
    await download.saveAs(exported)
    originalJson = fs.readFileSync(exported, "utf8")
    expect((JSON.parse(originalJson) as { secciones: unknown[] }).secciones.length).toBeGreaterThan(0)
    await expect(json.getByRole("textbox", { name: "JSON de la plantilla" })).toContainText('"$schema"')
    await json.getByRole("button", { name: "Cancelar" }).click()
    await expect(json).toBeHidden()

    const bibliography = sectionNamed(page, "11. Bibliografía")
    await sectionCard(bibliography, "11. Bibliografía").getByRole("button", { name: "Desplegar", exact: true }).click()
    await addToSection(bibliography, "Agregar sección")
    const created = page.locator("input[data-section-title]:focus")
    await expect(created).toHaveCount(1)
    await created.fill("Prueba E2E")
    const section = sectionNamed(page, "Prueba E2E")
    await expect(section.locator("[data-field-card]")).toHaveCount(0)
    const order = await sectionOrder(page)
    expect(order[order.indexOf("11. Bibliografía") + 1]).toBe("Prueba E2E")

    await addToSection(section, "Agregar texto fijo")
    await page.keyboard.type("Contenido del campo A")
    await section.locator("[data-field-card]").first().getByRole("textbox", { name: "Nombre", exact: true }).fill("Campo A")
    const fieldA = cardNamed(section, "Campo A")
    const contentA = fieldA.getByRole("textbox", { name: "Texto fijo de Campo A" })
    await contentA.click()
    await page.keyboard.press("ControlOrMeta+a")
    const format = fieldA.getByRole("toolbar", { name: "Formato del texto fijo" })
    await format.getByRole("button", { name: "Negrita" }).click()
    await format.getByRole("button", { name: "Centrar" }).click()
    await expect(contentA.locator("strong")).toHaveText("Contenido del campo A")
    await expect(contentA.locator("p").first()).toHaveCSS("text-align", "center")

    await addToSection(section, "Agregar pregunta")
    await expect(section.locator("[data-field-card]").last().getByRole("textbox", { name: "Nombre", exact: true })).toBeFocused()
    await page.keyboard.type("Campo B")
    expect(await fieldNamesIn(section)).toEqual(["Campo A", "Campo B"])

    const fieldB = cardNamed(section, "Campo B")
    await chooseInMore(fieldB, "Subir")
    expect(await fieldNamesIn(section)).toEqual(["Campo B", "Campo A"])
    await chooseInMore(fieldB, "Bajar")
    expect(await fieldNamesIn(section)).toEqual(["Campo A", "Campo B"])

    const sectionE2E = sectionCard(section, "Prueba E2E")
    await chooseInMore(sectionE2E, "Subir la sección")
    let sections = await sectionOrder(page)
    expect(sections.indexOf("Prueba E2E")).toBe(sections.indexOf("11. Bibliografía") - 1)
    await chooseInMore(sectionE2E, "Bajar la sección")
    sections = await sectionOrder(page)
    expect(sections.indexOf("Prueba E2E")).toBe(sections.indexOf("11. Bibliografía") + 1)

    await actions(page).getByRole("button", { name: "Deshacer", exact: true }).click()
    sections = await sectionOrder(page)
    expect(sections.indexOf("Prueba E2E")).toBe(sections.indexOf("11. Bibliografía") - 1)
    await actions(page).getByRole("button", { name: "Rehacer", exact: true }).click()
    sections = await sectionOrder(page)
    expect(sections.indexOf("Prueba E2E")).toBe(sections.indexOf("11. Bibliografía") + 1)

    await fieldB.locator("button[data-card-type]").click()
    await page.getByRole("menuitemradio", { name: "Tabla (el docente agrega filas)" }).click()
    await fieldB.getByLabel("Título de la tabla").fill("Prácticas E2E")
    await fieldB.getByLabel("Cada fila se llama").fill("práctica")
    await fieldB.getByRole("region", { name: "Columnas" }).getByLabel("Nombre", { exact: true }).first().fill("Actividad")
    const designed = page.waitForResponse((response) => /\/admin\/template\/[^/]+\/blocks\/design$/.test(response.url()))
    await fieldB.getByRole("button", { name: "Insertar tabla" }).click()
    expect((await designed).ok()).toBe(true)
    await expect(fieldB.getByRole("button", { name: "Tipo de pregunta: Tabla (el docente agrega filas)" })).toBeDisabled()
    await expect(fieldB.getByRole("region", { name: "Columnas" }).getByLabel("Nombre", { exact: true }).first()).toHaveValue("Actividad")

    await actions(page).getByRole("button", { name: "Diseño", exact: true }).click()
    const design = page.getByRole("dialog", { name: "Diseño del documento" })
    await design.getByRole("combobox", { name: "Márgenes" }).click()
    await page.getByRole("option", { name: "2,0 cm" }).click()
    await expect(design.getByRole("combobox", { name: "Márgenes" })).toHaveText("2,0 cm")
    await design.getByRole("button", { name: "Listo" }).click()
    await expect(design).toBeHidden()

    await fieldA.getByRole("button", { name: "Eliminar", exact: true }).click()
    await expect(toast(page, "Campo eliminado")).toBeVisible()
    expect(await fieldNamesIn(section)).toEqual(["Campo B"])

    await actions(page).getByRole("button", { name: "Vista previa" }).click()
    await expect(page.locator("article[data-preview='true']").first()).toBeVisible()
    await expect(page.locator("[data-form-preview] h3").filter({ hasText: "Prueba E2E" })).toBeVisible()
    await expect(page.getByRole("region", { name: "Sección Prueba E2E", exact: true })).toHaveCount(0)
    await actions(page).getByRole("button", { name: "Volver a editar" }).click()
    await expect(sectionE2E).toBeVisible()

    const teacherView = page.getByRole("button", { name: "Ver como docente" })
    const backToEditing = page.getByRole("button", { name: "Volver a editar" })
    await teacherView.click()
    await expect(backToEditing).toBeVisible()
    await expect(page.getByText("Vista de prueba del borrador sin guardar: así verá el formulario el docente. Lo que escriba aquí no se guarda")).toBeVisible()
    await expect(page.getByRole("tab", { name: "Prueba E2E" })).toBeVisible()
    await backToEditing.click()
    await expect(teacherView).toBeVisible()
    await expect(sectionE2E).toBeVisible()

    await expect(page.getByRole("button", { name: "Asistente IA", exact: true })).toHaveCount(0)

    const saved = page.waitForResponse((response) => /\/admin\/template\/[^/]+\/json$/.test(response.url()) && response.request().method() === "PUT")
    await actions(page).getByRole("button", { name: "Guardar", exact: true }).click()
    const impact = page.getByRole("dialog", { name: "Sílabos afectados" })
    await expect(impact).toContainText("Al reanudar el proceso de sílabos en pausa:")
    await expect(impact.locator("[data-impact-lines]")).toContainText("conserva")
    await impact.getByRole("button", { name: "Guardar", exact: true }).click()
    expect((await saved).ok()).toBe(true)
    await expect(toast(page, "Plantilla guardada")).toBeVisible()

    const stored = await query<{ title: string; label: string; content: string }>(
      `select s.titulo_seccion_plantilla as title, c.titulo_campo_plantilla as label, d.contenido_definicion_campo::text as content
         from secciones_plantilla s join campos_plantilla c on c.seccion_plantilla_id = s.seccion_plantilla_id and c.vigente_en_plantilla
         join definiciones_campo d on d.campo_plantilla_id = c.campo_plantilla_id and d.vigente_en_plantilla
        where s.vigente_en_plantilla and s.titulo_seccion_plantilla like 'Prueba E2E%'`,
    )
    expect(stored.map((row) => [row.title, row.label])).toEqual([["Prueba E2E", "Campo B"]])
    expect(stored[0]!.content).toContain("documentBlock")
    const [definition] = await query<{ margin: string; blocks: string }>("select definicion_plantilla->'document'->>'margin_cm' as margin, (definicion_plantilla->'blocks')::text as blocks from plantilla_silabo")
    expect(definition!.margin).toMatch(/^2(\.0)?$/)
    expect(definition!.blocks).toContain("Prácticas E2E")

    await page.goto("/admin/plantilla")
    await expect(page.getByText("Plantilla modificada durante la pausa")).toBeVisible()
    issues.expectClean()
  })

  test("admin restores the original template by importing the exported JSON", async ({ page, issues }, testInfo) => {
    fs.mkdirSync(testInfo.outputDir, { recursive: true })
    const file = testInfo.outputPath("plantilla-original.json")
    fs.writeFileSync(file, originalJson)

    await enterEditMode(page)
    const json = await openJsonDialog(page)
    await json.getByLabel("Archivo JSON de la plantilla").setInputFiles(file)
    await expect(json.getByRole("textbox", { name: "JSON de la plantilla" })).toContainText('"$schema"')
    const imported = page.waitForResponse((response) => /\/admin\/template\/[^/]+\/json$/.test(response.url()) && response.request().method() === "PUT")
    await json.getByRole("button", { name: "Aplicar y reemplazar" }).click()
    const impact = page.getByRole("dialog", { name: "Sílabos afectados" })
    await expect(impact).toContainText("Al reanudar el proceso de sílabos en pausa:")
    await impact.getByRole("button", { name: "Guardar", exact: true }).click()
    expect((await imported).ok()).toBe(true)
    await expect(json).toBeHidden()
    await expect(toast(page, "Plantilla actualizada desde el JSON")).toBeVisible()
    await expect(page.getByRole("region", { name: "Constructor de la plantilla en tarjetas" })).toBeHidden()
    await expect(page.getByRole("button", { name: "Editar", exact: true })).toBeEnabled()
    await expect(page.getByRole("heading", { name: "11. Bibliografía" })).toBeVisible()
    await expect(page.getByRole("heading", { name: /^Prueba E2E/ })).toHaveCount(0)
    expect(await templateState()).toEqual(before)
    issues.expectClean()
  })

  test("admin resumes the convocation and confirms that syllabi adapt to the template", async ({ page, issues }) => {
    const resumed = page.waitForResponse((response) => /\/reanudar$/.test(response.url()) && response.request().postData()?.includes("confirmar_rehacer") === true)
    await convocationOption(page, /^Reanudar/)
    expect((await resumed).status()).toBe(200)
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await expect(rowNamed(page, /\S/, "button").first()).toContainText(/Abiert/)
    expect(await convocationState()).toBe("abierto")

    await page.goto("/admin/plantilla")
    await expect(page.getByRole("button", { name: "Editar", exact: true })).toBeDisabled()
    await expect(page.getByText("Plantilla modificada durante la pausa")).toHaveCount(0)
    expect(await templateState()).toEqual(before)
    issues.expectClean([/^http 422: POST .*\/admin\/processes\/[^/]+\/reanudar$/, /^console: Failed to load resource: the server responded with a status of 422 .* @ .*\/admin\/periodos$/])
  })

  test("admin finalizes the convocation and opens a new period with its convocation", async ({ page, issues }) => {
    const snapshot = snapshotDatabase("before-new-period")
    try {
      await page.goto("/admin/periodos")
      await expect(page.getByRole("button", { name: "Nuevo periodo académico" })).toBeDisabled()
      await convocationOption(page, /^Finalizar/)
      await expect(rowNamed(page, /\S/, "button").first()).toContainText(/Finalizad/)
      expect(await convocationState()).toBeUndefined()

      const periodsBefore = await query<{ code: string }>("select codigo_periodo_academico as code from periodos_academicos")
      await page.getByRole("button", { name: "Nuevo periodo académico" }).click()
      const dialog = page.getByRole("dialog")
      await pickDate(page, "convocation-period-starts", new Date(Date.UTC(2027, 3, 5)))
      await pickDate(page, "convocation-period-ends", new Date(Date.UTC(2027, 7, 27)))
      await dialog.getByRole("button", { name: "Siguiente" }).click()
      await pickDate(page, "convocation-starts", new Date(Date.UTC(2027, 2, 22)))
      await pickDate(page, "convocation-due", new Date(Date.UTC(2027, 3, 12)))
      await dialog.getByRole("button", { name: "Abrir proceso de sílabos" }).click()
      await expect(toast(page, "Proceso de sílabos abierto")).toBeVisible()
      await expect(page.getByRole("dialog")).toHaveCount(0)

      const periods = await query<{ code: string; starts: string; ends: string; state: string }>(
        `select p.codigo_periodo_academico as code, p.fecha_inicio_periodo::text as starts, p.fecha_fin_periodo::text as ends, c.estado_convocatoria_universidad as state
           from periodos_academicos p join convocatorias_universidad c on c.periodo_academico_id = p.periodo_academico_id
          where p.fecha_inicio_periodo = '2027-04-05'`,
      )
      expect(periods).toHaveLength(1)
      expect(periods[0]).toMatchObject({ starts: "2027-04-05", ends: "2027-08-27", state: "abierto" })
      expect(periodsBefore.map((period) => period.code)).not.toContain(periods[0]!.code)
      await expect(rowNamed(page, periods[0]!.code, "button")).toBeVisible()
      expect(await templateState()).toEqual(before)
      issues.expectClean()
    } finally {
      snapshot.restore()
    }
  })

  test("the stored conversations of the removed template assistant stay as they were", async () => {
    const [count] = await query<{ total: string }>("select count(*) as total from mensajes_ia m join sesiones_ia s on s.sesion_ia_id = m.sesion_ia_id where s.plantilla_id is not null")
    expect(Number(count!.total)).toBe(aiMessagesBefore)
  })
})
