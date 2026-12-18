import fs from "node:fs"
import path from "node:path"
import { test as setup } from "@playwright/test"
import { accounts, storageStateOf, type AccountKey } from "./support/accounts"
import { loginAs } from "./support/session"

const keys: AccountKey[] = ["admin", "coordinator", "teacher", "teacher2", "teacher3", "librarian"]

for (const key of keys) {
  setup(`authenticate ${key}`, async ({ page }) => {
    const file = storageStateOf(key)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    await loginAs(page, accounts[key])
    // The pending-steps checklist opens once per person and role and remembers it in localStorage.
    // Saving before it loads would make it pop up again in every test, over dialogs and floating buttons.
    await page.waitForLoadState("networkidle")
    const session = (await (await page.request.get("/api/v1/session", { headers: { Accept: "application/json", Referer: page.url() } })).json()) as { user: { id: string }; active_role: { id: string } }
    await page.evaluate((key) => localStorage.setItem(key, "1"), `setup-checklist-seen:${session.user.id}:${session.active_role.id}`)
    await page.context().storageState({ path: file })
  })
}
