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

const FIRST = [message("q1", "usuario", "¿Cuál es el prerrequisito?"), message("a1", "asistente", "Es **Álgebra lineal**.")]
const SHOWN_AT_MOST = 100

async function openChat(page: Page, messages: Message[] = [...FIRST]): Promise<{ messages: Message[]; viewport: Locator; field: Locator }> {
  await page.route(/\/teacher\/syllabi\/[^/]+\/assistant(\/messages)?$/, async (route) => {
    if (route.request().method() === "POST") {
      messages.push(message("q2", "usuario", (route.request().postDataJSON() as { message: string }).message), message("a2", "asistente", "", { status: "pendiente" }))
      return route.fulfill({ status: 202, json: { message: "El pedido quedó registrado.", assistant_message_id: "a2" } })
    }
    return route.fulfill({ json: { available: true, busy: messages.some(({ status }) => status !== "completado"), messages: messages.slice(-SHOWN_AT_MOST) } })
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

  test("after selecting text, or opening the steps of an earlier answer with the keyboard, the chat keeps its place, and the next question comes into view", async ({ page, issues }) => {
    const steps = [{ tool: "leer_campos", ok: true, detail: ["Unidades curriculares"] }]
    const { messages, viewport, field } = await openChat(page, [message("q0", "usuario", "¿Qué temas van?"), message("a0", "asistente", LONG_ANSWER, { steps }), ...FIRST])
    await field.fill("Reparta las horas")
    await field.press("Enter")
    answerWith(messages, { status: "completado", content: LONG_ANSWER })
    const answer = viewport.getByText("Le sugiero este reparto.").last()
    await expect(answer).toBeInViewport()

    const start = await scrolled(viewport)
    const box = (await viewport.boundingBox())!
    await answer.hover()
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height + 30, { steps: 6 })
    await expect.poll(() => scrolled(viewport)).toBeGreaterThan(start + 100)
    await page.mouse.up()
    const reading = await scrolled(viewport)
    await field.click()
    for (let line = 0; line < 5; line += 1) await page.keyboard.press("Shift+Enter")
    await expect.poll(() => field.evaluate((element) => element.clientHeight)).toBeGreaterThan(100)
    expect(await scrolled(viewport)).toBe(reading)

    const earlier = viewport.getByRole("button", { name: "Consulto el sílabo" }).first()
    await earlier.focus()
    await page.keyboard.press("Enter")
    await expect(viewport.getByText("Unidades curriculares").first()).toBeInViewport()
    await page.waitForTimeout(300)
    await expect(earlier).toBeInViewport()

    await field.fill("Y ahora la bibliografía")
    await field.press("Enter")
    await expect(viewport.getByText("Y ahora la bibliografía")).toBeInViewport()
    issues.expectClean()
  })

  test("in a chat with more messages than are shown, a new question still comes into view", async ({ page, issues }) => {
    const long = Array.from({ length: SHOWN_AT_MOST / 2 }, (_, index) => [message(`p${index}`, "usuario", `Pregunta ${index + 1}`), message(`r${index}`, "asistente", `Respuesta ${index + 1}`)]).flat()
    const { messages, viewport, field } = await openChat(page, long)
    await expect(viewport.getByText("Pregunta 50")).toBeInViewport()
    for (const question of ["Primera de más", "Segunda de más"]) {
      await field.fill(question)
      await field.press("Enter")
      await expect(viewport.getByText(question)).toBeInViewport()
      answerWith(messages, { status: "completado", content: LONG_ANSWER, id: `fin-${question}` })
      await expect(viewport.getByText("Le sugiero este reparto.").last()).toBeInViewport()
      await expect(viewport.getByText(question)).toBeInViewport()
    }
    issues.expectClean()
  })

  test("if the assistant cannot be downloaded the syllabus stays on screen and says so", async ({ page }) => {
    await page.route(/\/teacher\/syllabi\/[^/]+\/assistant$/, (route) => route.fulfill({ json: { available: true, busy: false, messages: [] } }))
    await page.goto(`/docente/mis-silabos/${await editableSyllabusOf(accounts.teacher.email)}`)
    const button = page.getByRole("button", { name: "Asistente IA" })
    await expect(button).toBeVisible()
    const title = await page.getByRole("heading", { level: 1 }).textContent()
    await page.route(/\/_next\/static\/.*\.(js|css)/, (route) => route.abort())
    await button.click()
    await expect(page.getByText("No se pudo abrir el asistente")).toBeVisible()
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title!)
    await expect(button).toHaveAttribute("aria-expanded", "false")
  })
})
