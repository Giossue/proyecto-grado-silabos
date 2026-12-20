import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { accounts, type AccountKey } from "./support/accounts"
import { userName } from "./support/db"
import { rowNamed } from "./support/ui"
import { expect, test, watchPage } from "./support/fixtures"
import type { Page } from "@playwright/test"
import { addTeacherParallel, fillBibliography, fillIdentification, fillOutcomes, fillPlanning, fillRichText, openCoordinationReview, openLastSection, openSection, approvedRevisionOf, openTrackedReview, stampCount, openTeacherSyllabus, restartFromReview, settleAutosave, teacherListItem, signApproval, signBibliography, signFinalSyllabus, submitSyllabus, syllabusStateOf, trackAutosave } from "./support/syllabus"

const subject = "Cálculo I"
const CATALOG_UNAVAILABLE = [/^http 503: GET \S+\/api\/v1\/teacher\/library-catalog\/search\?/, /^console: Failed to load resource: the server responded with a status of 503 /]

/** Opens the submission Biblioteca still has to review; approved parallels of the same subject stay in the list. */
async function openPendingLibraryReview(page: Page): Promise<void> {
  await page.goto("/biblioteca/revision/cola")
  await expect(page.getByRole("table", { name: "Revisiones de biblioteca" })).toBeVisible()
  await rowNamed(page, subject).filter({ hasText: "Pendiente" }).getByRole("link", { name: subject, exact: true }).click()
}

async function finishLeftoverReview(actor: (key: AccountKey) => Promise<Page>): Promise<void> {
  for (let step = 0; step < 6; step++) {
    const teacher = await actor("teacher")
    await openTeacherSyllabus(teacher, subject)
    const { state, stage } = await syllabusStateOf(teacher)
    if (state === "aprobado") return
    if (state === "correccion_solicitada") {
      await submitSyllabus(teacher, { unchanged: true })
    } else if (state === "en_revision" && stage === "coordinacion") {
      const coordinator = await actor("coordinator")
      await openCoordinationReview(coordinator, subject)
      await signApproval(coordinator, accounts.coordinator)
      await expect(coordinator.locator("[data-sonner-toast]").first()).toBeVisible()
    } else if (state === "en_revision" && stage === "biblioteca") {
      const librarian = await actor("librarian")
      await openPendingLibraryReview(librarian)
      await signBibliography(librarian, accounts.librarian)
      await expect(librarian.locator("[data-sonner-toast]").first()).toBeVisible()
    } else if (state === "en_revision" && stage === "docente") {
      await signFinalSyllabus(teacher, accounts.teacher)
    } else {
      throw new Error(`The leftover syllabus is ${state} (${stage ?? "no stage"}) and cannot be taken to approval.`)
    }
  }
  throw new Error("The leftover syllabus did not reach approval.")
}

test.describe.serial("syllabus lifecycle", () => {
  let copiedParallel = ""

  test("coordinator restarts the syllabus when a previous run left it submitted", async ({ actor }) => {
    const teacher = await actor("teacher")
    await teacher.goto("/docente/mis-silabos")
    const item = teacherListItem(teacher, subject)
    await expect(item).toBeVisible()
    const state = (await item.innerText()).trim()
    if (/Sin iniciar|Borrador/.test(state)) {
      test.info().annotations.push({ type: "precondition", description: `the syllabus is already editable (${state}), nothing to restart` })
      return
    }
    await finishLeftoverReview(actor)
    const coordinator = await actor("coordinator")
    await openTrackedReview(coordinator, subject)
    await restartFromReview(coordinator)
    await teacher.reload()
    await expect(item).toContainText(/Sin iniciar|Borrador/)
  })

  test("teacher fills every field type, autosaves and submits without a signature", async ({ actor }) => {
    const page = await actor("teacher")
    const health = watchPage(page)
    trackAutosave(page)
    await openTeacherSyllabus(page, subject)

    const stamp = String(Date.now())
    const description = `Se adaptan materiales con letra ampliada (${stamp})`
    await fillIdentification(page, description)
    await fillPlanning(page)
    await fillRichText(page)
    await fillOutcomes(page)
    const { catalogTitle } = await fillBibliography(page, stamp)
    test.info().annotations.push({ type: "koha", description: catalogTitle ? `catalog result added: ${catalogTitle}` : "catalog unreachable, filled manually" })

    await page.reload()
    await openSection(page, /^1\. Identi/)
    await expect(page.getByRole("textbox", { name: /^Breve descripción/ })).toHaveText(description)
    await expect(page.getByRole("textbox", { name: /^Formación y experiencia académica/ })).not.toHaveText("")

    await openLastSection(page)
    await expect(page.getByRole("button", { name: "Enviar", exact: true })).toBeVisible()
    await submitSyllabus(page)
    health.expectClean(catalogTitle ? [] : CATALOG_UNAVAILABLE)
  })

  test("coordinator reviews first and requests a correction once", async ({ actor }) => {
    const page = await actor("coordinator")
    const health = watchPage(page)
    await openCoordinationReview(page, subject)
    await expect(page.getByRole("region", { name: "Documento del sílabo" })).toBeVisible()
    await expect(page.getByRole("heading", { level: 1, name: subject })).toBeVisible()
    await expect(page.getByRole("button", { name: "Comparar con la versión anterior" })).toHaveCount(0)
    await page.getByRole("button", { name: "Solicitar corrección" }).click()
    const dialog = page.getByRole("dialog", { name: "Solicitar corrección" })
    await expect(dialog.getByText("Después de que el docente corrija")).toHaveCount(0)
    await dialog.getByLabel(/^Nota para el docente/).fill("Revise los resultados de aprendizaje de la unidad 2")
    await dialog.getByRole("button", { name: "Solicitar corrección" }).click()
    await expect(dialog).toBeHidden()
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible()
    health.expectClean()
  })

  test("teacher addresses the coordinator correction and resubmits", async ({ actor }) => {
    const page = await actor("teacher")
    const health = watchPage(page)
    trackAutosave(page)
    await openTeacherSyllabus(page, subject)
    await expect(page.getByText("Revise los resultados de aprendizaje de la unidad 2")).toBeVisible()
    await openSection(page, /^6\. Distribución/)
    const unit = page.getByRole("button", { name: /^Tabla 2\b/ })
    if ((await unit.getAttribute("aria-expanded")) !== "true") await unit.click()
    await page
      .getByRole("region", { name: /^Tabla 2\b/ })
      .getByRole("textbox", { name: "Resultados de aprendizaje, tabla 2" })
      .fill(`Aplica derivadas parciales a problemas de optimización (${Date.now()})`)
    await settleAutosave(page)
    await submitSyllabus(page)
    health.expectClean()
  })

  test("coordinator approves the corrected version with a signature and it goes to the library", async ({ actor }) => {
    const page = await actor("coordinator")
    const health = watchPage(page)
    await openCoordinationReview(page, subject)
    await signApproval(page, accounts.coordinator)
    await expect(page.locator("[data-sonner-toast]").first()).toContainText("Sílabo aprobado. Pasa a Biblioteca para firmar la bibliografía")
    health.expectClean()
  })

  test("librarian reviews the approved bibliography and returns it once with a comment", async ({ actor }) => {
    const page = await actor("librarian")
    const health = watchPage(page)
    await openPendingLibraryReview(page)
    await expect(page.getByRole("heading", { level: 1, name: subject })).toBeVisible()
    await expect(page.getByRole("article", { name: "Bibliografía" })).toContainText("Ecuaciones diferenciales")
    await page.getByRole("button", { name: "Devolver al docente" }).click()
    const dialog = page.getByRole("dialog", { name: "Devolver al docente" })
    await dialog.getByRole("group", { name: "Libros de Complementaria" }).getByRole("checkbox", { name: /^1\. Ecuaciones diferenciales/ }).check()
    await dialog.getByRole("group", { name: "Motivos del libro 1 de Complementaria" }).getByRole("checkbox").first().check()
    await dialog.getByRole("button", { name: "Devolver al docente" }).click()
    await expect(dialog).toBeHidden()
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible()
    health.expectClean()
  })

  test("teacher fixes the returned bibliography and resubmits", async ({ actor }) => {
    const page = await actor("teacher")
    const health = watchPage(page)
    trackAutosave(page)
    await openTeacherSyllabus(page, subject)
    await expect(page.getByText("Corrección solicitada").first()).toBeVisible()
    await expect(page.getByText("Biblioteca").first()).toBeVisible()
    await openSection(page, /^11\. Bibliografía/)
    const complementary = page.getByRole("group", { name: "Complementaria", exact: true }).getByRole("table")
    await complementary.getByRole("textbox", { name: "Título, fila 1" }).fill(`Ecuaciones diferenciales, 2.ª edición ${Date.now()}`)
    await settleAutosave(page)
    await submitSyllabus(page)
    health.expectClean()
  })

  test("the resubmission starts again at coordination, which compares and approves it", async ({ actor }) => {
    const librarian = await actor("librarian")
    await librarian.goto("/biblioteca/revision/cola")
    await expect(librarian.getByRole("table", { name: "Revisiones de biblioteca" })).toBeVisible()
    await expect(rowNamed(librarian, subject).filter({ hasText: "Revisado" }).first()).toBeVisible()

    const page = await actor("coordinator")
    const health = watchPage(page)
    await openCoordinationReview(page, subject)
    await expect(page.getByRole("region", { name: "Documento del sílabo" })).toBeVisible()
    await signApproval(page, accounts.coordinator)
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible()
    health.expectClean()
  })

  test("librarian signs the bibliography after coordination", async ({ actor }) => {
    const page = await actor("librarian")
    const health = watchPage(page)
    await openPendingLibraryReview(page)
    await expect(page.getByRole("article", { name: "Bibliografía" })).toContainText("2.ª edición")
    await signBibliography(page, accounts.librarian)
    await expect(page.locator("[data-sonner-toast]").first()).toContainText("Bibliografía firmada. Queda pendiente la firma del docente")
    health.expectClean()
  })

  test("teacher signs last, once coordination and the library signed", async ({ actor }) => {
    const page = await actor("teacher")
    await openTeacherSyllabus(page, subject)
    await expect(page.getByText("Pendiente de firma docente")).toBeVisible()
    await signFinalSyllabus(page, accounts.teacher)
  })

  test("worker generates the PDF and the coordinator downloads it with three signature stamps", async ({ actor }) => {
    const page = await actor("coordinator")
    const health = watchPage(page)
    await openTrackedReview(page, subject)
    const reviewPath = new URL(page.url()).pathname
    await page.goto(`${reviewPath}/documentos`)
    await expect(page.getByRole("heading", { level: 1, name: "PDF del sílabo" })).toBeVisible()
    const download = page.waitForEvent("download")
    await expect(page.getByRole("button", { name: "Descargar PDF" })).toBeEnabled({ timeout: 60_000 })
    await page.getByRole("button", { name: "Descargar PDF" }).click()
    const file = path.join(test.info().outputDir, "approved.pdf")
    await (await download).saveAs(file)
    expect(fs.readFileSync(file).subarray(0, 5).toString()).toBe("%PDF-")
    const text = execFileSync("pdftotext", ["-layout", file, "-"], { encoding: "utf8" })
    test.info().annotations.push({ type: "pdf-stamps", description: String(stampCount(text)) })
    expect(stampCount(text)).toBe(3)

    const popup = page.waitForEvent("popup")
    await page.getByRole("button", { name: "Ver PDF" }).click()
    await expect.poll(async () => (await popup).url()).toMatch(/^blob:/)
    health.expectClean()
  })

  test("coordinator browses the version history", async ({ actor }) => {
    const page = await actor("coordinator")
    const health = watchPage(page)
    await openTrackedReview(page, subject)
    await page.getByRole("button", { name: "Más", exact: true }).click()
    await page.getByRole("menuitem", { name: "Historial" }).click()
    const versions = page.getByRole("complementary", { name: "Historial de versiones" })
    await expect(versions.getByRole("button", { name: /^Versión 3 · Aprobada/ })).toBeVisible()
    await expect(versions).toContainText("Biblioteca devolvió al docente")
    await expect(versions).toContainText("Biblioteca firmó la bibliografía")
    await expect(versions).toContainText("Revise los resultados de aprendizaje de la unidad 2")
    await versions.getByRole("button", { name: /^Versión 1 · Primer envío/ }).click()
    await expect(versions.getByRole("button", { name: /^Versión 1 · Primer envío/ })).toHaveAttribute("aria-current", "true")
    await expect(page.getByRole("region", { name: "Documento del sílabo" })).toBeVisible()
    await versions.getByRole("button", { name: "Cerrar" }).click()
    await expect(versions).toBeHidden()
    health.expectClean()
  })

  test("teacher and librarian open the approved PDF and their documents pages", async ({ actor }) => {
    const teacher = await actor("teacher")
    const teacherHealth = watchPage(teacher)
    await openTeacherSyllabus(teacher, subject)
    await expect(teacher.getByText("Aprobado").first()).toBeVisible()
    const popup = teacher.waitForEvent("popup")
    await teacher.getByRole("button", { name: "Ver PDF" }).click()
    await expect.poll(async () => (await popup).url()).toMatch(/^blob:/)
    const revision = await approvedRevisionOf(teacher)
    await teacher.goto(`/docente/revisiones/${revision}/documentos`)
    await expect(teacher.getByRole("heading", { level: 1, name: "PDF del sílabo" })).toBeVisible()
    await expect(teacher.getByRole("button", { name: "Descargar PDF" })).toBeEnabled()
    await teacher.goto(`/revisiones/${revision}/documentos`)
    await expect(teacher).toHaveURL(new RegExp(`/docente/revisiones/${revision}/documentos$`))
    await teacher.goto("/docente/historial")
    await expect(teacher.getByRole("heading", { level: 1, name: "Historial" })).toBeVisible()
    teacherHealth.expectClean()

    const librarian = await actor("librarian")
    const librarianHealth = watchPage(librarian)
    await librarian.goto("/biblioteca/revision/historial")
    await expect(librarian.getByRole("heading", { level: 1, name: "Historial" })).toBeVisible()
    await librarian.goto("/biblioteca/revision/cola")
    await librarian.getByRole("button", { name: "Filtros", exact: true }).click()
    await librarian.getByRole("group", { name: "Filtros de la tabla" }).getByRole("combobox", { name: "Estado" }).click()
    await librarian.getByRole("option", { name: "Aprobado", exact: true }).click()
    await librarian.keyboard.press("Escape")
    await rowNamed(librarian, subject).first().getByRole("link", { name: subject, exact: true }).click()
    await expect(librarian.getByRole("heading", { level: 1, name: subject })).toBeVisible()
    await librarian.goto(`/revisiones/${revision}/documentos`)
    await expect(librarian).toHaveURL(new RegExp(`/biblioteca/revision/cola/${revision}$`))
    await expect(librarian.getByRole("heading", { level: 1, name: subject })).toBeVisible()
    const libraryPdf = librarian.waitForEvent("popup")
    await librarian.getByRole("button", { name: "Ver PDF" }).click()
    await expect.poll(async () => (await libraryPdf).url()).toMatch(/^blob:/)
    librarianHealth.expectClean()
  })

  test("teacher copies a new parallel from parallel A and submits it", async ({ actor }) => {
    const page = await actor("teacher")
    const health = watchPage(page)
    const coordinator = await actor("coordinator")
    const code = await addTeacherParallel(coordinator, subject, await userName(accounts.teacher.email))
    copiedParallel = code
    await page.goto("/docente/mis-silabos")
    const target = page
      .getByRole("list", { name: "Mis sílabos" })
      .getByRole("listitem")
      .filter({ has: page.getByRole("heading", { name: subject, exact: true }) })
      .filter({ has: page.getByText(`Paralelo: ${code}`, { exact: true }) })
    await expect(teacherListItem(page, subject)).toBeVisible()
    await expect(target).toHaveCount(1)
    await expect(target).toContainText("Sin iniciar")
    await target.getByRole("heading", { name: subject, exact: true }).click()
    await page.getByRole("button", { name: "Copiar desde paralelo A" }).click()
    const dialog = page.getByRole("dialog", { name: "¿Copiar desde el paralelo A?" })
    await dialog.getByRole("button", { name: "Copiar contenido" }).click()
    await expect(dialog).toBeHidden()
    await openSection(page, /^1\. Identi/)
    await expect(page.getByRole("textbox", { name: /^Breve descripción/ })).toHaveText(/Se adaptan materiales con letra ampliada/)
    await submitSyllabus(page)
    health.expectClean()
  })

  test("coordinator approves the copied parallel and restarts it; the restarted parallel keeps its syllabus", async ({ actor }) => {
    const page = await actor("coordinator")
    const health = watchPage(page)
    await page.goto("/coordinacion/revision/cola")
    const queue = page.getByRole("table", { name: "Revisiones de coordinación" })
    await expect(queue).toBeVisible()
    const queued = rowNamed(queue, subject).first()
    if (await queued.isVisible()) {
      await queued.getByRole("link", { name: subject, exact: true }).click()
      await signApproval(page, accounts.coordinator)
    }

    const librarian = await actor("librarian")
    await librarian.goto("/biblioteca/revision/cola")
    await expect(librarian.getByRole("table", { name: "Revisiones de biblioteca" })).toBeVisible()
    const libraryRow = rowNamed(librarian, subject).filter({ hasText: "Pendiente" }).first()
    if (await libraryRow.isVisible()) {
      await libraryRow.getByRole("link", { name: subject, exact: true }).click()
      await signBibliography(librarian, accounts.librarian)
    }

    expect(copiedParallel).not.toBe("")
    const signingTeacher = await actor("teacher")
    await openTeacherSyllabus(signingTeacher, subject, copiedParallel)
    await signFinalSyllabus(signingTeacher, accounts.teacher)

    await page.goto("/coordinacion/revision/seguimiento")
    await rowNamed(page.getByRole("table", { name: "Seguimiento del proceso de sílabos" }), subject)
      .filter({ has: page.getByText(`Paralelo ${copiedParallel}`, { exact: true }) })
      .filter({ hasText: "Aprobado" })
      .getByRole("link", { name: subject, exact: true })
      .click()
    await expect(page.getByRole("heading", { level: 1, name: subject })).toBeVisible()
    await restartFromReview(page)
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible()

    const teacher = await actor("teacher")
    await teacher.goto("/docente/mis-silabos")
    await expect(teacherListItem(teacher, subject, copiedParallel)).toContainText(/Sin iniciar|Borrador/)
    await page.goto("/coordinacion/materias-asignaciones")
    await page.getByRole("cell", { name: subject, exact: true }).click()
    const parallels = page.getByRole("dialog", { name: "Paralelos y docentes de la materia" })
    await expect(parallels.getByRole("button", { name: `Editar paralelo ${copiedParallel}` })).toBeVisible()
    await expect(parallels.getByRole("button", { name: `Eliminar paralelo ${copiedParallel}` })).toHaveCount(0)
    health.expectClean()
  })
})
