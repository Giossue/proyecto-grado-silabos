import path from "node:path"
import { expect, type Locator, type Page } from "@playwright/test"
import { certificatePassword, signaturesDir, type Account } from "./accounts"
import { chooseFirstOption, chooseOption, rowNamed } from "./ui"

const autosaveUrl = /\/api\/v1\/teacher\/syllabi\/[^/]+\/fields\/[^/]+$/

export function autosaved(page: Page): Promise<unknown> {
  return page.waitForResponse((response) => autosaveUrl.test(response.url()) && response.request().method() === "PATCH" && response.ok())
}

const trackers = new WeakMap<Page, { pending: number; last: number }>()

export function trackAutosave(page: Page): void {
  if (trackers.has(page)) return
  const state = { pending: 0, last: Date.now() }
  trackers.set(page, state)
  const isSave = (url: string, method: string) => autosaveUrl.test(url) && method === "PATCH"
  page.on("request", (request) => {
    if (!isSave(request.url(), request.method())) return
    state.pending += 1
    state.last = Date.now()
  })
  const done = (request: { url(): string; method(): string }) => {
    if (!isSave(request.url(), request.method())) return
    state.pending -= 1
    state.last = Date.now()
  }
  page.on("requestfinished", done)
  page.on("requestfailed", done)
}

export async function settleAutosave(page: Page, quietMs = 1_200): Promise<void> {
  const state = trackers.get(page)
  if (!state) throw new Error("trackAutosave(page) must run before settleAutosave(page)")
  const started = Date.now()
  await expect
    .poll(() => state.pending === 0 && Date.now() - Math.max(state.last, started) >= quietMs, { timeout: 30_000, intervals: [200] })
    .toBe(true)
}

export const teacherListItem = (page: Page, subject: string, parallel = "A"): Locator =>
  page
    .getByRole("list", { name: "Mis sílabos" })
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name: subject, exact: true }) })
    .filter({ has: page.getByText(`Paralelo: ${parallel}`, { exact: true }) })

export async function openTeacherSyllabus(page: Page, subject: string, parallel = "A"): Promise<void> {
  await page.goto("/docente/mis-silabos")
  await teacherListItem(page, subject, parallel).getByRole("heading", { name: subject, exact: true }).click()
  await expect(page.getByRole("heading", { level: 1, name: subject })).toBeVisible()
}

export async function restartFromReview(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Más" }).click()
  await page.getByRole("menuitem", { name: "Reiniciar sílabo" }).click()
  const confirm = page.getByRole("dialog", { name: "¿Reiniciar sílabo?" })
  const reset = page.waitForResponse((response) => /\/reset$/.test(response.url()) && response.request().method() === "POST")
  await confirm.getByRole("button", { name: "Reiniciar sílabo" }).click()
  expect((await reset).status()).toBe(200)
}

export async function openCoordinationReview(page: Page, subject: string): Promise<void> {
  await page.goto("/coordinacion/revision/cola")
  await page.getByRole("table", { name: "Revisiones de coordinación" }).getByRole("link", { name: subject, exact: true }).click()
  await expect(page.getByRole("heading", { level: 1, name: subject })).toBeVisible()
}

export async function openTrackedReview(page: Page, subject: string, parallel = "A"): Promise<void> {
  await page.goto("/coordinacion/revision/seguimiento")
  await rowNamed(page.getByRole("table", { name: "Seguimiento del proceso de sílabos" }), subject)
    .filter({ has: page.getByText(`Paralelo ${parallel}`, { exact: true }) })
    .getByRole("link", { name: subject, exact: true })
    .click()
  await expect(page.getByRole("heading", { level: 1, name: subject })).toBeVisible()
}

export async function syllabusStateOf(page: Page): Promise<{ state: string; stage: string | null }> {
  const syllabus = new URL(page.url()).pathname.split("/").pop()
  const response = await page.request.get(`/api/v1/teacher/syllabi/${syllabus}`, { headers: { Accept: "application/json", Referer: page.url() } })
  expect(response.ok()).toBe(true)
  const body = (await response.json()) as { syllabus: { state: string; review_stage?: string | null } }
  return { state: body.syllabus.state, stage: body.syllabus.review_stage ?? null }
}

export async function approvedRevisionOf(page: Page): Promise<string> {
  const syllabus = new URL(page.url()).pathname.split("/").pop()
  const response = await page.request.get(`/api/v1/teacher/syllabi/${syllabus}`, { headers: { Accept: "application/json", Referer: page.url() } })
  expect(response.ok()).toBe(true)
  const body = (await response.json()) as { syllabus: { approved_revision_id: string | null } }
  expect(body.syllabus.approved_revision_id).toBeTruthy()
  return body.syllabus.approved_revision_id!
}

export const stampCount = (text: string): number => (text.match(/Firmado electrónicamente por/gi) ?? []).length

const sectionTabs = (page: Page): Locator => page.getByRole("tablist", { name: "Secciones del sílabo" })
const HOLD_MESSAGE = "Complete este campo para pasar a la siguiente sección."

/** Presses «Siguiente». When the wizard holds the section, fills what it marks as missing and presses again. */
async function nextSection(page: Page): Promise<void> {
  const tabs = sectionTabs(page).getByRole("tab")
  const selectedIndex = (): Promise<number> => tabs.evaluateAll((items) => items.findIndex((item) => item.getAttribute("aria-selected") === "true"))
  const from = await selectedIndex()
  const next = page.getByRole("navigation", { name: "Secciones anterior y siguiente" }).getByRole("button", { name: "Siguiente" })
  const held = page.getByText(HOLD_MESSAGE).first()
  await next.click()
  await expect.poll(async () => (await selectedIndex()) > from || (await held.isVisible())).toBe(true)
  if ((await selectedIndex()) > from) return
  const missing = page.getByText(HOLD_MESSAGE)
  for (let filled = 0; filled < 20 && (await missing.count()) > 0; filled += 1) {
    const held = missing.first().locator("xpath=..")
    const choice = held.getByRole("combobox", { name: /^Elegir en / }).and(held.locator('[aria-invalid="true"]'))
    if ((await choice.count()) > 0) {
      await chooseFirstOption(page, choice.first())
      continue
    }
    const box = held.locator('[data-invalid="true"]').getByRole("textbox").first()
    const text = `Completado por la prueba ${filled + 1}`
    if (await box.evaluate((element) => element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) await box.fill(text)
    else {
      await box.click()
      await page.keyboard.type(text, { delay: 10 })
    }
  }
  await settleAutosave(page)
  await next.click()
  await expect.poll(selectedIndex).toBeGreaterThan(from)
}

/** The teacher wizard opens one section at a time: a locked tab is reached by completing the sections before it. */
export async function openSection(page: Page, name: string | RegExp): Promise<void> {
  const tab = sectionTabs(page).getByRole("tab", { name })
  for (let step = 0; step < 20 && (await tab.isDisabled()); step += 1) await nextSection(page)
  await tab.click()
  await expect(tab).toHaveAttribute("aria-selected", "true")
}

export async function openLastSection(page: Page): Promise<void> {
  const tab = sectionTabs(page).getByRole("tab").last()
  for (let step = 0; step < 20 && (await tab.isDisabled()); step += 1) await nextSection(page)
  await tab.click()
  await expect(tab).toHaveAttribute("aria-selected", "true")
}

export async function pickToday(page: Page, trigger: Locator): Promise<void> {
  await trigger.click()
  await page.getByRole("grid").last().getByRole("button", { name: /^Hoy, / }).click()
  await expect(page.getByRole("grid")).toHaveCount(0)
}

async function fillEmpty(scope: Locator, valueFor: (name: string) => string): Promise<void> {
  const boxes = scope.getByRole("textbox")
  const count = await boxes.count()
  for (let index = 0; index < count; index += 1) {
    const box = boxes.nth(index)
    if (!(await box.isEditable()) || (await box.innerText()).trim() !== "" || (await box.inputValue().catch(() => "")).trim() !== "") continue
    await box.fill(valueFor((await box.getAttribute("aria-label")) ?? ""))
  }
}

const weeklyHours: Record<string, string> = { ACD: "3", APE: "2", AA: "4" }
const hoursOf = (name: string): string | undefined => weeklyHours[name.split(",")[0] ?? ""]

export async function fillIdentification(page: Page, description: string): Promise<void> {
  await openSection(page, /^1\. Identi/)
  const disability = page.getByRole("combobox", { name: "Elegir en Estudiantes con discapacidad" })
  if (!(await disability.innerText()).includes("Sí")) await chooseOption(page, disability, "Sí")
  await page.getByRole("textbox", { name: /^Tipo de discapacidad/ }).fill("Baja visión")
  await page.getByRole("textbox", { name: /^Breve descripción/ }).fill(description)
  const campus = page.getByRole("combobox", { name: "Elegir en Campus universitario" })
  if ((await campus.innerText()).trim() === "Elegir") await chooseOption(page, campus, "Matriz Dr. Gabriel Galarza López")
  const formation = page.getByRole("textbox", { name: /^Formación y experiencia académica/ })
  if ((await formation.innerText()).trim() === "") {
    await formation.click()
    await page.keyboard.type("Ingeniero en Sistemas; magíster en Ingeniería de Software.", { delay: 10 })
  }
  await settleAutosave(page)
}

export async function fillPlanning(page: Page): Promise<void> {
  await openSection(page, /^6\. Distribución/)
  const units = page.getByRole("button", { name: /^Tabla \d+/ })
  const count = await units.count()
  for (let index = 0; index < count; index += 1) {
    const toggle = units.nth(index)
    if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click()
    const region = page.getByRole("region", { name: new RegExp(`^Tabla ${index + 1}\\b`) })
    await region.getByRole("textbox", { name: `Nombre de la unidad, tabla ${index + 1}` }).fill(`Unidad ${index + 1}: fundamentos`)
    await region.getByRole("textbox", { name: `Resultados de aprendizaje, tabla ${index + 1}` }).fill(`Resuelve problemas de la unidad ${index + 1}`)
    await fillEmpty(region.getByRole("table"), (name) => hoursOf(name) ?? `Contenido ${name}`)
  }
  await settleAutosave(page)
}

export async function fillRichText(page: Page): Promise<void> {
  await openSection(page, /^7\. Metodología/)
  const editors = page.locator('[contenteditable="true"]')
  await expect(editors.first()).toBeVisible()
  const count = await editors.count()
  expect(count).toBeGreaterThan(0)
  for (let index = 0; index < count; index += 1) {
    const editor = editors.nth(index)
    await editor.click()
    await page.keyboard.press("ControlOrMeta+a")
    await page.keyboard.press("Delete")
    await page.keyboard.type("Aprendizaje basado en ", { delay: 20 })
    await page.keyboard.press("ControlOrMeta+b")
    await page.keyboard.type("problemas", { delay: 20 })
    await page.keyboard.press("ControlOrMeta+b")
    await page.keyboard.type(" y proyectos.", { delay: 20 })
  }
  await expect(editors.first().locator("strong")).toHaveText("problemas")
  const toolbar = page.getByRole("toolbar").first()
  await editors.first().click()
  await page.keyboard.press("End")
  await page.keyboard.press("Enter")
  await toolbar.getByRole("button", { name: "Lista con viñetas" }).click()
  await page.keyboard.type("Trabajo colaborativo", { delay: 20 })
  await settleAutosave(page)
  await expect(editors.first().locator("ul li")).toHaveText("Trabajo colaborativo")
}

export async function fillOutcomes(page: Page): Promise<void> {
  await openSection(page, /^9\. Relación/)
  const table = page.getByRole("table", { name: "Relación con el perfil de egreso" })
  const rows = await table.getByRole("checkbox", { name: /^ALTA A, fila \d+$/ }).count()
  expect(rows).toBeGreaterThan(0)
  for (let row = 1; row <= rows; row += 1) {
    const own = table.getByRole("textbox", { name: `Resultados de aprendizaje de la asignatura, fila ${row}` })
    if ((await own.isEditable()) && (await own.inputValue()).trim() === "") await own.fill(`Resultado ${row} de la asignatura`)
    await table.getByRole("checkbox", { name: `ALTA A, fila ${row}` }).check()
    await table.getByRole("textbox", { name: `Resultados de aprendizaje que aportan al perfil de egreso de la carrera, fila ${row}` }).fill(`Resultado ${row} del perfil de egreso`)
  }
  await settleAutosave(page)
}

export async function fillBook(page: Page, region: Locator, row: number, title: string): Promise<void> {
  const values: [string, string][] = [
    ["Autor", "García, Ana"],
    ["Título", title],
    ["Año", "2020"],
    ["Ciudad", "Quito"],
    ["Editorial", "Editorial Universitaria"],
    ["ISBN", "978-9942-00-000-0"],
    ["Código", `UEB-${row}`],
  ]
  for (const [column, value] of values) {
    await region.getByRole("textbox", { name: `${column}, fila ${row}` }).fill(value)
  }
  await settleAutosave(page)
}

export async function addFromCatalog(page: Page, group: Locator): Promise<string | null> {
  await group.getByRole("button", { name: "Buscar en la biblioteca física" }).click()
  const dialog = page.getByRole("dialog", { name: "Buscar en la biblioteca física" })
  await dialog.getByRole("textbox", { name: "Texto a buscar" }).fill("programación")
  const response = page.waitForResponse((candidate) => candidate.url().includes("/library-catalog/search"), { timeout: 30_000 }).catch(() => null)
  await dialog.getByRole("button", { name: "Buscar" }).click()
  const result = await response
  const add = dialog.getByRole("button", { name: /^Agregar / }).first()
  let title: string | null = null
  if (result !== null && result.ok() && (await add.isVisible({ timeout: 15_000 }).catch(() => false))) {
    title = ((await add.getAttribute("aria-label")) ?? "").replace(/^Agregar /, "")
    await add.click()
    await expect(dialog.getByRole("button", { name: `Agregar ${title}` })).toHaveText("Agregado")
    await dialog.getByRole("button", { name: "Cerrar" }).first().click()
  } else {
    await dialog.getByRole("button", { name: "Cerrar" }).first().click()
  }
  await expect(dialog).toBeHidden()
  return title
}

export async function fillBibliography(page: Page, stamp: string): Promise<{ catalogTitle: string | null }> {
  await openSection(page, /^11\. Bibliografía/)
  const basic = page.getByRole("group", { name: "Básica", exact: true })
  const catalogTitle = await addFromCatalog(page, basic)
  if (catalogTitle) {
    await settleAutosave(page)
    const titles = await basic.getByRole("textbox", { name: /^Título, fila \d+$/ }).evaluateAll((boxes) => boxes.map((box) => (box as HTMLInputElement).value))
    expect(titles).toContain(catalogTitle)
    const emptyRow = titles.findIndex((value) => value.trim() === "")
    if (emptyRow >= 0) {
      await basic.getByRole("button", { name: `Quitar fila ${emptyRow + 1}` }).click()
      await settleAutosave(page)
    }
  } else {
    await fillBook(page, basic.getByRole("table"), 1, `Cálculo vectorial ${stamp}`)
  }
  const complementary = page.getByRole("group", { name: "Complementaria", exact: true })
  await fillBook(page, complementary.getByRole("table"), 1, `Ecuaciones diferenciales ${stamp}`)
  return { catalogTitle }
}

export async function signWith(page: Page, dialogName: string, account: Account, confirm: string): Promise<void> {
  const dialog = page.getByRole("dialog", { name: dialogName })
  await expect(dialog).toBeVisible()
  await dialog.locator("#signature-certificate").setInputFiles(path.join(signaturesDir, account.p12))
  await dialog.locator("#signature-password").fill(certificatePassword())
  await dialog.getByRole("button", { name: confirm }).click()
  const mismatch = dialog.getByText(/^Este certificado no corresponde a su cuenta\. Es una instalación de pruebas/)
  let confirmedMismatch = false
  await expect(async () => {
    if (!confirmedMismatch && (await mismatch.isVisible())) {
      confirmedMismatch = true
      await dialog.getByRole("button", { name: confirm }).click()
    }
    await expect(dialog).toBeHidden({ timeout: 2_000 })
  }).toPass({ timeout: 60_000 })
}

/** «Enviar» lives at the end of the last section. */
export async function submitSyllabus(page: Page, options: { unchanged?: boolean } = {}): Promise<void> {
  await openLastSection(page)
  const send = page.getByRole("button", { name: "Enviar", exact: true })
  await expect(send).toBeEnabled()
  await send.click()
  const dialog = page.getByRole("dialog", { name: "¿Enviar a revisión?" })
  if (!options.unchanged) await expect(dialog.getByText("No ha cambiado nada desde que pidieron la corrección")).toBeHidden()
  await dialog.getByRole("button", { name: "Enviar", exact: true }).click()
  await expect(page.getByText("Sílabo enviado correctamente")).toBeVisible()
  await expect(page).toHaveURL(/\/docente\/mis-silabos$/)
}

/** La ventana de firma trae la fecha puesta con hoy si hoy cae en el periodo; si no, se elige hoy en el calendario. */
async function chooseSigningDate(page: Page, name: string): Promise<void> {
  const trigger = page.getByRole("dialog", { name }).getByRole("button", { name: /^Fecha de / })
  if (/Elegir fecha/.test(await trigger.innerText())) await pickToday(page, trigger)
}

export async function signFinalSyllabus(page: Page, account: Account): Promise<void> {
  await page.getByRole("button", { name: "Firmar y finalizar" }).click()
  await chooseSigningDate(page, "Firmar y finalizar")
  await signWith(page, "Firmar y finalizar", account, "Firmar y finalizar")
  await expect(page.getByText("Sílabo firmado y finalizado")).toBeVisible()
  await expect(page).toHaveURL(/\/docente\/mis-silabos$/)
}

/** Coordination signs the approval after choosing the review date. */
export async function signApproval(page: Page, account: Account): Promise<void> {
  await page.getByRole("button", { name: "Firmar y aprobar" }).click()
  await chooseSigningDate(page, "Firmar y aprobar")
  await signWith(page, "Firmar y aprobar", account, "Firmar y aprobar")
}

/** Biblioteca signs the bibliography that Coordinación already approved; the teacher signs last. */
export async function signBibliography(page: Page, account: Account): Promise<void> {
  await page.getByRole("button", { name: "Firmar bibliografía" }).click()
  await chooseSigningDate(page, "Firmar bibliografía")
  await signWith(page, "Firmar bibliografía", account, "Firmar")
}

export async function addTeacherParallel(page: Page, subject: string, teacherName: string): Promise<string> {
  await page.goto("/coordinacion/materias-asignaciones")
  await page.getByRole("cell", { name: subject, exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Paralelos y docentes de la materia" })
  await dialog.getByRole("button", { name: "Agregar paralelo" }).click()
  const code = await chooseFirstOption(page, dialog.getByRole("combobox", { name: "Código del nuevo paralelo" }))
  await chooseOption(page, dialog.getByRole("combobox", { name: "Jornada del nuevo paralelo" }), "Vespertina")
  await chooseOption(page, dialog.getByRole("combobox", { name: "Docente del nuevo paralelo" }), teacherName)
  await dialog.getByRole("button", { name: "Guardar nuevo paralelo" }).click()
  await expect(dialog.getByRole("row").filter({ has: page.getByRole("cell", { name: code, exact: true }) })).toContainText(teacherName)
  await dialog.getByRole("button", { name: "Cerrar" }).last().click()
  return code
}

/** Removes a parallel whose syllabus was never started, so each run gives back the letter it took. */
export async function removeTeacherParallel(page: Page, subject: string, code: string): Promise<void> {
  await page.goto("/coordinacion/materias-asignaciones")
  await page.getByRole("cell", { name: subject, exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Paralelos y docentes de la materia" })
  await dialog.getByRole("button", { name: `Eliminar paralelo ${code}` }).click()
  await expect(dialog.getByRole("cell", { name: code, exact: true })).toHaveCount(0)
  await dialog.getByRole("button", { name: "Cerrar" }).last().click()
}

export async function submitSampleSyllabus(page: Page, subject: string): Promise<boolean> {
  trackAutosave(page)
  await page.goto("/docente/mis-silabos")
  const item = teacherListItem(page, subject)
  await expect(item.or(page.getByText("Todavía no hay un proceso de sílabos abierto"))).toBeVisible()
  if (!(await item.isVisible()) || !/Sin iniciar|Borrador/.test(await item.innerText())) return false
  await openTeacherSyllabus(page, subject)
  const stamp = String(Date.now())
  await fillIdentification(page, `Se adaptan materiales con letra ampliada (${stamp})`)
  await fillPlanning(page)
  await fillRichText(page)
  await fillOutcomes(page)
  await fillBibliography(page, stamp)
  await submitSyllabus(page)
  return true
}
