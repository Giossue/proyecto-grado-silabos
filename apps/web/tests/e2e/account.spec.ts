import { accounts, storageStateOf } from "./support/accounts"
import { addUnreadNotices } from "./support/db"
import { expect, test } from "./support/fixtures"
import type { Locator, Page } from "@playwright/test"
import { toast } from "./support/ui"
import { DARK_MODE_AVAILABLE } from "../../src/lib/darkMode"

async function saveWith(page: Page, button: Locator): Promise<void> {
  const saved = page.waitForResponse((response) => ["PUT", "PATCH", "POST"].includes(response.request().method()) && response.url().includes("/api/v1/"))
  await button.click()
  expect((await saved).ok()).toBe(true)
}

test.use({ storageState: storageStateOf("teacher") })

test.describe.serial("account", () => {
  test("notifications: list, filter, mark read, open and mark all read", async ({ page, issues }) => {
    await addUnreadNotices(accounts.teacher.email, 2)
    await page.goto("/docente/notificaciones")
    await expect(page.getByRole("heading", { level: 1, name: "Notificaciones" })).toBeVisible()
    const articles = page.getByRole("main").getByRole("article")
    const filters = page.getByRole("navigation", { name: "Filtrar notificaciones" })
    const listed = page.waitForResponse((response) => /\/notifications\?/.test(response.url()) && !response.url().includes("status=unread"))
    await filters.getByRole("button", { name: "Todas" }).click()
    await listed
    await expect(articles.first()).toBeVisible()
    const texts = await articles.allInnerTexts()
    const index = texts.findIndex((text) => text.includes("Nueva"))
    expect(index).toBeGreaterThanOrEqual(0)
    await articles.nth(index).getByRole("button", { name: "Marcar leída" }).click()
    await expect(articles.nth(index)).not.toContainText("Nueva")
    await expect(articles.nth(index).getByRole("button", { name: "Marcar leída" })).toHaveCount(0)
    const unreadListed = page.waitForResponse((response) => response.url().includes("status=unread"))
    await filters.getByRole("button", { name: "No leídas" }).click()
    await unreadListed
    await expect(articles.filter({ hasNotText: "Nueva" })).toHaveCount(0)
    for (const text of await page.getByRole("main").getByRole("article").allInnerTexts()) expect(text).toContain("Nueva")
    await page.getByRole("navigation", { name: "Filtrar notificaciones" }).getByRole("button", { name: "Todas" }).click()
    const openable = page.getByRole("main").getByRole("article").filter({ has: page.getByRole("button", { name: "Abrir" }) }).first()
    if (await openable.isVisible()) {
      await openable.getByRole("button", { name: "Abrir" }).click()
      await expect(page).not.toHaveURL(/\/docente\/notificaciones$/)
      await page.goto("/docente/notificaciones")
    }
    await page.getByRole("button", { name: /^Notificaciones/ }).first().click()
    const panel = page.getByRole("dialog", { name: "Notificaciones" })
    await expect(panel).toBeVisible()
    await panel.getByRole("button", { name: "Cerrar notificaciones" }).click()
    await expect(panel).toBeHidden()
    const markAll = page.getByRole("button", { name: "Marcar todas como leídas" })
    await expect(markAll).toBeEnabled()
    const marked = page.waitForResponse((response) => /notifications\/read-all$/.test(response.url()))
    await markAll.click()
    expect((await marked).ok()).toBe(true)
    await page.reload()
    await filters.getByRole("button", { name: "Todas" }).click()
    await expect(page.getByRole("main").getByRole("article").first()).toBeVisible()
    await expect(page.getByRole("main").getByRole("article").filter({ hasText: "Nueva" })).toHaveCount(0)
    issues.expectClean()
  })

  test("profile shows the account data read-only", async ({ page, issues }) => {
    await page.goto("/docente/configuracion/perfil")
    await expect(page.getByRole("textbox", { name: "Correo electrónico" })).toHaveValue("docente1@email.com")
    await expect(page.getByRole("textbox", { name: "Nombre completo" })).toBeDisabled()
    issues.expectClean()
  })

  test("email preferences are saved and restored", async ({ page, issues }) => {
    await page.goto("/docente/configuracion/notificaciones")
    const digest = page.getByRole("switch", { name: "Resumen diario" })
    const save = page.getByRole("button", { name: "Guardar" })
    const initial = (await digest.getAttribute("aria-checked")) === "true"
    await digest.click()
    await saveWith(page, save)
    await expect(toast(page)).toBeVisible()
    await page.reload()
    await expect(digest).toHaveAttribute("aria-checked", String(!initial))
    await digest.click()
    await saveWith(page, save)
    await page.reload()
    await expect(digest).toHaveAttribute("aria-checked", String(initial))
    issues.expectClean()
  })

  test("settings no longer have the «Perfil docente» tab: the formation is written in the syllabus", async ({ page, issues }) => {
    await page.goto("/docente/configuracion/perfil")
    await expect(page.getByRole("link", { name: "Seguridad" })).toBeVisible()
    await expect(page.getByRole("link", { name: "Perfil docente" })).toHaveCount(0)
    await expect(page.getByText("Formación y experiencia")).toHaveCount(0)
    issues.expectClean()
  })

  test("accessibility preferences apply and reset", async ({ page, issues }) => {
    await page.goto("/docente/mis-silabos")
    const html = page.locator("html")
    const fontScale = () => html.evaluate((element) => element.style.getPropertyValue("--font-scale"))
    await page.getByRole("button", { name: "Abrir preferencias de accesibilidad" }).click()
    const menu = page.getByRole("menu", { name: "Preferencias de accesibilidad" })
    await expect(menu).toContainText("115%")
    await expect.poll(fontScale).toBe("1.15")
    await menu.getByRole("menuitem", { name: "Aumentar texto" }).click()
    await expect(menu).toContainText("120%")
    await expect.poll(fontScale).toBe("1.2")
    await menu.getByRole("menuitemcheckbox", { name: "Alto contraste" }).click()
    await expect(html).toHaveAttribute("data-a11y-theme", "high-contrast")
    await menu.getByRole("menuitem", { name: "Restablecer" }).click()
    await expect(menu).toBeHidden()
    await expect.poll(fontScale).toBe("1.15")
    await expect(html).not.toHaveAttribute("data-a11y-theme")
    await page.getByRole("button", { name: "Abrir preferencias de accesibilidad" }).click()
    await expect(menu).toContainText("115%")
    await page.keyboard.press("Escape")
    await expect(menu).toBeHidden()
    issues.expectClean()
  })

  test("theme toggle switches to dark and back while dark mode is available", async ({ page, issues }) => {
    await page.goto("/docente/mis-silabos")
    const html = page.locator("html")
    await page.locator("header [data-user-menu]").click()
    if (!DARK_MODE_AVAILABLE) {
      await expect(page.getByRole("menuitem", { name: /^Tema (oscuro|claro)$/ })).toHaveCount(0)
      await expect(html).not.toHaveClass(/dark/)
      issues.expectClean()
      return
    }
    await page.getByRole("menuitem", { name: "Tema oscuro" }).click()
    await expect(html).toHaveClass(/dark/)
    await page.reload()
    await expect(html).toHaveClass(/dark/)
    await page.locator("header [data-user-menu]").click()
    await page.getByRole("menuitem", { name: "Tema claro" }).click()
    await expect(html).not.toHaveClass(/dark/)
    issues.expectClean()
  })
})
