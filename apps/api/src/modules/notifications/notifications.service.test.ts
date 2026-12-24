import { describe, expect, it, vi } from "vitest"
import type { AppSession, BridgeDeps } from "../../server/auth/types"
import type { NotificationDestinationsRepository } from "./notification-destinations.repository"
import type { NotificationsRepository } from "./notifications.repository"
import { NotificationsService } from "./notifications.service"

const sessionOf = (activeRole: { role: string; careerId: string | null } | null) => ({ user: { id: "u-1" }, activeRole }) as unknown as AppSession

describe("what is pending for the menu", () => {
  it("says if a required document is missing: to the coordinator, one of the career, and to Administration, an institutional one", async () => {
    const documentsMissing = vi.fn(async (careerId: string | null) => careerId === "c-1" || careerId === null)
    const repository = { pendingRoles: async () => ["docente"], documentsMissing } as unknown as NotificationsRepository
    const service = new NotificationsService(repository, {} as NotificationDestinationsRepository, {} as BridgeDeps)

    expect(await service.pending(sessionOf({ role: "coordinador", careerId: "c-1" }))).toEqual({ roles: ["docente"], documents_missing: true })
    expect(await service.pending(sessionOf({ role: "coordinador", careerId: "c-2" }))).toEqual({ roles: ["docente"], documents_missing: false })
    expect(await service.pending(sessionOf({ role: "administrador", careerId: null }))).toEqual({ roles: ["docente"], documents_missing: true })
    expect(documentsMissing.mock.calls).toEqual([["c-1"], ["c-2"], [null]])
    for (const role of [null, { role: "docente", careerId: "c-1" }, { role: "coordinador", careerId: null }])
      expect(await service.pending(sessionOf(role))).toEqual({ roles: ["docente"], documents_missing: false })
    expect(documentsMissing).toHaveBeenCalledTimes(3)
  })
})
