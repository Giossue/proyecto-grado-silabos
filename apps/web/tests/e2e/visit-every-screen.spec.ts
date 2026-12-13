import type { Page } from "@playwright/test"
import { routeTable } from "../../src/lib/routeTable"
import { accounts, storageStateOf, type AccountKey } from "./support/accounts"
import { approvedCareerRevisionOf, careerSubjectCodes, latestCareerRevisionOf, latestLibraryRevision, latestSyllabusOf, snapshotDatabase, type DatabaseSnapshot } from "./support/db"
import { expect, test, watchPage } from "./support/fixtures"
import { submitSampleSyllabus } from "./support/syllabus"

type Visit = { path: string; landsOn?: RegExp }

const ownRoutes = (prefix: string): string[] =>
  routeTable.filter((route) => route.path.startsWith(prefix) && !route.path.includes(":") && !route.redirect).map((route) => route.path)

async function expectScreen(page: Page, visit: Visit): Promise<void> {
  await page.goto(visit.path)
  await page.waitForLoadState("networkidle")
  if (visit.landsOn) await expect(page).toHaveURL(visit.landsOn)
  else await expect(page).toHaveURL(new RegExp(`${visit.path.replace(/[?]/g, "\\?")}$`))
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible()
  await expect(page.getByText("Página no encontrada")).toHaveCount(0)
  await expect(page.getByText(/No se pudo cargar|No se pudieron cargar/)).toHaveCount(0)
}

async function walk(page: Page, visits: Visit[]): Promise<void> {
  const issues = watchPage(page)
  for (const visit of visits) {
    await test.step(visit.path, () => expectScreen(page, visit))
  }
  issues.expectClean()
}

/** Code of the first career of the teacher's history, or undefined when there are no past periods. */
const historyCareerCode = async (page: Page): Promise<string | undefined> => {
  const response = await page.request.get("/api/v1/teacher/history", { headers: { Accept: "application/json", Referer: page.url() } })
  const body = (await response.json()) as { careers?: { code: string }[] }
  return body.careers?.[0]?.code
}

const roleScreens: Record<string, { key: AccountKey; visits: () => Visit[] }> = {
  administration: {
    key: "admin",
    visits: () => [
      ...ownRoutes("/admin/"),
      { path: "/admin/estructura-academica/facultades" },
      { path: "/admin/estructura-academica/carreras" },
      { path: "/admin/panel", landsOn: /\/admin\/periodos$/ },
      { path: "/admin/puesta-en-marcha", landsOn: /\/admin\/periodos$/ },
      { path: "/panel", landsOn: /\/admin\/periodos$/ },
      { path: "/notificaciones", landsOn: /\/admin\/notificaciones$/ },
      { path: "/configuracion/perfil", landsOn: /\/admin\/configuracion\/perfil$/ },
      { path: "/configuracion/seguridad", landsOn: /\/admin\/configuracion\/seguridad$/ },
    ].map((visit) => (typeof visit === "string" ? { path: visit } : visit)),
  },
  coordination: {
    key: "coordinator",
    visits: () => [
      ...ownRoutes("/coordinacion/").map((path) => ({ path })),
      { path: "/coordinacion/puesta-en-marcha", landsOn: /\/coordinacion\/revisiones$/ },
      { path: "/coordinacion/documentos-apoyo", landsOn: /\/coordinacion\/proyecto-carrera\?tab=documentos$/ },
      { path: "/rol", landsOn: /\/coordinacion\/revisiones$/ },
    ],
  },
  teaching: { key: "teacher", visits: () => ownRoutes("/docente/").map((path) => ({ path })) },
  library: { key: "librarian", visits: () => ownRoutes("/biblioteca/").map((path) => ({ path })) },
}

test.describe("content security policy", () => {
  test.use({ storageState: storageStateOf("teacher") })

  test("the screens are served under the full policy and cross-origin isolated, so the walks below catch any violation", async ({ page }) => {
    const response = await page.goto("/docente/mis-silabos")
    const policy = (response?.headers()["content-security-policy"] ?? "").split("; ")
    expect(policy).toEqual(expect.arrayContaining(["default-src 'self'", "script-src 'self' 'unsafe-inline'", "form-action 'self'", "frame-ancestors 'self'"]))
    expect(response?.headers()["cross-origin-opener-policy"]).toBe("same-origin")
    expect(await page.evaluate(() => window.crossOriginIsolated)).toBe(true)
  })
})

for (const [area, { key, visits }] of Object.entries(roleScreens)) {
  test.describe(`${area} screens`, () => {
    test.use({ storageState: storageStateOf(key) })

    test(`every ${area} screen loads without console errors or failed requests`, async ({ page }) => {
      await walk(page, visits())
    })
  })
}

const SAMPLE_SUBJECT = "Cálculo I"
const NO_SUBMISSION = "no convocation is open for the teacher, so no syllabus can be submitted to review"

test.describe("screens reached from data", () => {
  let snapshot: DatabaseSnapshot | null = null
  let submitted = true

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(240_000)
    if (await latestLibraryRevision()) return
    snapshot = snapshotDatabase("before-sample-syllabus")
    const context = await browser.newContext({ storageState: storageStateOf("teacher") })
    submitted = await submitSampleSyllabus(await context.newPage(), SAMPLE_SUBJECT)
    await context.close()
  })

  test.afterAll(() => {
    snapshot?.restore()
  })

  test.describe("teacher", () => {
    test.use({ storageState: storageStateOf("teacher") })

    test("syllabus detail, career history and documents load", async ({ page }) => {
      const issues = watchPage(page)
      await page.goto("/docente/mis-silabos")
      const listed = page.getByRole("list", { name: "Mis sílabos" }).getByRole("heading").first()
      const noConvocation = page.getByText("Todavía no hay un proceso de sílabos abierto")
      await expect(listed.or(noConvocation)).toBeVisible()
      if (await listed.isVisible()) await listed.click()
      else await page.goto(`/docente/mis-silabos/${await latestSyllabusOf(accounts.teacher.email)}`)
      await expect(page).toHaveURL(/\/docente\/mis-silabos\/[0-9a-f-]{36}$/)
      await expect(page.getByRole("tablist", { name: "Secciones del sílabo" }).or(page.getByRole("region", { name: "Vista previa del sílabo" }))).toBeVisible()
      const career = await historyCareerCode(page)
      if (career) await expectScreen(page, { path: `/docente/historial/${career}` })
      issues.expectClean()

      await page.goto("/docente/historial/CODIGO-QUE-NO-EXISTE")
      await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible()
    })
  })

  test.describe("coordinator", () => {
    test.use({ storageState: storageStateOf("coordinator") })

    test("subject career project, review, review history and documents load", async ({ page }) => {
      const issues = watchPage(page)
      await page.goto("/coordinacion/proyecto-carrera")
      await expect(page.getByRole("tab", { name: "Banco de opciones" })).toHaveAttribute("aria-selected", "true")
      await expect(page.getByRole("tab", { name: "Documentos de apoyo" })).toBeVisible()
      // The career project no longer links each subject; its old page still answers by address.
      const codes = await careerSubjectCodes(accounts.coordinator.email, SAMPLE_SUBJECT)
      expect(codes).not.toBeNull()
      await page.goto(`/coordinacion/proyecto-carrera/${codes!.malla.toLowerCase()}/${codes!.subject.toLowerCase()}`)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Proyecto de carrera de ${SAMPLE_SUBJECT}`)

      await page.goto("/coordinacion/revisiones?tab=seguimiento")
      await expect(page.getByRole("table", { name: "Seguimiento del proceso de sílabos" })).toBeVisible()
      await page.waitForLoadState("networkidle")
      const reviewed = page.getByRole("table", { name: "Seguimiento del proceso de sílabos" }).getByRole("row").getByRole("link")
      if ((await reviewed.count()) > 0) {
        await reviewed.first().click()
      } else {
        test.skip(!submitted, NO_SUBMISSION)
        const revision = await latestCareerRevisionOf(accounts.coordinator.email)
        expect(revision).not.toBeNull()
        await page.goto(`/coordinacion/revisiones/${revision}`)
      }
      await expect(page).toHaveURL(/\/coordinacion\/revisiones\/[0-9a-f-]{36}$/)
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
      const review = new URL(page.url()).pathname
      const approved = await approvedCareerRevisionOf(accounts.coordinator.email)
      if (approved) await expectScreen(page, { path: `/coordinacion/revisiones/${approved}/documentos` })
      else test.info().annotations.push({ type: "data", description: "no approved syllabus with a generated PDF yet, the documents screen is covered by the syllabus lifecycle" })
      await page.getByRole("button", { name: "Historial" }).click()
      await expect(page.getByRole("complementary", { name: "Historial de versiones" })).toBeVisible()
      issues.expectClean()
    })
  })

  test.describe("librarian", () => {
    test.use({ storageState: storageStateOf("librarian") })

    test("review detail loads", async ({ page }) => {
      const issues = watchPage(page)
      await page.goto("/biblioteca/revisiones")
      await expect(page.getByRole("table", { name: "Revisiones de biblioteca" })).toBeVisible()
      await page.waitForLoadState("networkidle")
      const rows = page.getByRole("table", { name: "Revisiones de biblioteca" }).getByRole("row").getByRole("link")
      if ((await rows.count()) > 0) {
        await rows.first().click()
      } else {
        test.skip(!submitted, NO_SUBMISSION)
        const revision = await latestLibraryRevision()
        expect(revision).not.toBeNull()
        await page.goto(`/biblioteca/revisiones/${revision}`)
      }
      await expect(page).toHaveURL(/\/biblioteca\/revisiones\/[0-9a-f-]{36}$/)
      // A pending review shows the bibliography to check; an approved one shows the whole approved syllabus.
      await expect(page.getByRole("article", { name: "Bibliografía" }).or(page.getByRole("region", { name: "Vista previa del sílabo" }))).toBeVisible()
      issues.expectClean()
    })
  })
})

test.describe("removed screens", () => {
  test.use({ storageState: storageStateOf("admin") })

  test("Auditoría and Reportes are gone from the menu and answer not found", async ({ page }) => {
    await page.goto("/admin/periodos")
    const menu = page.getByRole("list").filter({ has: page.getByRole("link", { name: "Periodos académicos" }) }).first()
    await expect(menu.getByRole("link", { name: "Usuarios y roles" })).toBeVisible()
    await expect(page.getByRole("link", { name: /Auditoría|Reportes/ })).toHaveCount(0)
    for (const path of ["/admin/auditoria", "/admin/reportes"]) {
      const response = await page.goto(path)
      expect(response?.status()).toBe(404)
      await expect(page.getByText("Página no encontrada").first()).toBeVisible()
    }
    for (const path of ["/api/v1/admin/audit-events", "/api/v1/admin/reports"]) {
      const response = await page.request.get(path, { headers: { Accept: "application/json", Referer: page.url() } })
      expect(response.status()).toBe(404)
    }
  })
})
