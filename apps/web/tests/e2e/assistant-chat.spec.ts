import type { Locator, Page } from "@playwright/test"
import { accounts, storageStateOf } from "./support/accounts"
import { editableSyllabusOf } from "./support/db"
import { expect, test } from "./support/fixtures"

type Message = { id: string; role: "usuario" | "asistente"; status: string; content: string; error: null; created_at: string; sources: object[]; steps: object[] }

const message = (id: string, role: Message["role"], content: string, extra: Partial<Message> = {}): Message => ({
  id, role, status: "completado", content, error: null, created_at: new Date().toISOString(), sources: [], steps: [], ...extra,
})
const LONG_ANSWER = [
  "Le sugiero este reparto.",
  "| Unidad | Docencia | Práctica |\n|---|---|---|\n| 1. Límites | 24 | 16 |\n| 2. Derivadas | 24 | 16 |",
  ...Array.from({ length: 14 }, (_, index) => `**Tema ${index + 1}**\n\n- Concepto y propiedades [1]\n- Ejercicios de aplicación`),
].join("\n\n")

async function openChat(page: Page): Promise<{ messages: Message[]; viewport: Locator; field: Locator }> {
  const messages = [message("q1", "usuario", "¿Cuál es el prerrequisito?"), message("a1", "asistente", "Es **Álgebra lineal**.")]
  await page.route(/\/teacher\/syllabi\/[^/]+\/assistant(\/messages)?$/, async (route) => {
    if (route.request().method() === "POST") {
      messages.push(message("q2", "usuario", (route.request().postDataJSON() as { message: string }).message), message("a2", "asistente", "", { status: "pendiente" }))
      return route.fulfill({ status: 202, json: { message: "El pedido quedó registrado.", assistant_message_id: "a2" } })
    }
    return route.fulfill({ json: { available: true, busy: messages.some(({ status }) => status !== "completado"), messages } })
  })
  await page.goto(`/docente/mis-silabos/${await editableSyllabusOf(accounts.teacher.email)}`)
  await page.getByRole("button", { name: "Asistente IA" }).click()
  return { messages, viewport: page.getByRole("region", { name: "Conversación con el asistente" }), field: page.getByRole("textbox", { name: "Tu pedido al asistente" }) }
}

const answerWith = (messages: Message[], extra: Partial<Message>): void => void Object.assign(messages.at(-1)!, extra)
const scrolled = (viewport: Locator): Promise<number> => viewport.evaluate((element) => Math.round(element.scrollTop))

test.use({ storageState: storageStateOf("teacher") })

test.describe("teacher assistant chat", () => {
  test("Enter sends the request and a long answer is read from its beginning, with what it looked at folded in one line", async ({ page, issues }) => {
    const { messages, viewport, field } = await openChat(page)
    await field.fill("Reparta las horas")
    await field.press("Enter")
    await expect(viewport.getByText("Reparta las horas")).toBeVisible()
    answerWith(messages, { status: "en_ejecucion", steps: [{ tool: "leer_campos", ok: true, detail: ["Unidades curriculares"] }] })
    await expect(viewport.getByText("Unidades curriculares")).toBeVisible()

    answerWith(messages, { status: "completado", content: LONG_ANSWER, sources: [{ n: 1, title: "Límites", url: "https://scielo.org/limites", site: "scielo.org", summary: "Límites laterales." }] })
    await expect(viewport.getByText("Le sugiero este reparto.")).toBeInViewport()
    await expect(viewport.getByText("Reparta las horas")).toBeInViewport()
    await expect(viewport.getByRole("cell", { name: "1. Límites" })).toBeVisible()
    await expect(viewport.getByText("Tema 14")).not.toBeInViewport()
    await expect(viewport.getByText("Unidades curriculares")).toBeHidden()
    await viewport.getByRole("button", { name: "Consulto el sílabo" }).click()
    await expect(viewport.getByText("Unidades curriculares")).toBeVisible()
    issues.expectClean()
  })

  test("the conversation stays where the teacher left it after dragging the scrollbar and writing, and after seeing the sources", async ({ page, issues }) => {
    const { messages, viewport, field } = await openChat(page)
    await field.fill("Reparta las horas")
    await field.press("Enter")
    await expect(viewport.getByText("Reparta las horas")).toBeVisible()
    answerWith(messages, { status: "completado", content: LONG_ANSWER, sources: [{ n: 1, title: "Límites", url: "https://scielo.org/limites", site: "scielo.org", summary: "Límites laterales." }] })
    await expect(viewport.getByText("Le sugiero este reparto.")).toBeInViewport()
    const start = await scrolled(viewport)

    const box = (await viewport.boundingBox())!
    const thumb = await viewport.evaluate((element) => ((element.scrollTop + element.clientHeight / 2) / element.scrollHeight) * element.clientHeight)
    const x = box.x + box.width - 4
    await page.mouse.move(x, box.y + thumb)
    await page.mouse.down()
    await page.mouse.move(x, box.y + thumb + 80, { steps: 5 })
    await page.mouse.up()
    const reading = await scrolled(viewport)
    expect(reading).toBeGreaterThan(start)
    await field.click()
    for (let line = 0; line < 5; line += 1) {
      await page.keyboard.type("otra línea")
      await page.keyboard.press("Shift+Enter")
    }
    await expect.poll(() => field.evaluate((element) => element.clientHeight)).toBeGreaterThan(100)
    expect(await scrolled(viewport)).toBe(reading)

    const sources = viewport.getByRole("button", { name: "1 página web" })
    await sources.scrollIntoViewIfNeeded()
    const before = await scrolled(viewport)
    await sources.click()
    await expect(page.getByRole("heading", { name: "Resultados de búsqueda" })).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(sources).toBeFocused()
    expect(await scrolled(viewport)).toBe(before)
    issues.expectClean()
  })
})
