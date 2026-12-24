import { describe, expect, it, vi } from "vitest"
import type { AppSession, BridgeDeps } from "../../server/auth/types"
import type { NotificationDestinationsRepository } from "./notification-destinations.repository"
import type { NotificationsRepository } from "./notifications.repository"
import { NotificationsService } from "./notifications.service"

const sessionOf = (activeRole: { role: string; careerId: string | null } | null) => ({ user: { id: "u-1" }, activeRole }) as unknown as AppSession

describe("what is pending for the menu", () => {
  it("says if the career of the active coordinator lacks a required document, and asks for nobody else", async () => {
    const documentsMissing = vi.fn(async (careerId: string) => careerId === "c-1")
    const repository = { pendingRoles: async () => ["docente"], documentsMissing } as unknown as NotificationsRepository
    const service = new NotificationsService(repository, {} as NotificationDestinationsRepository, {} as BridgeDeps)

    expect(await service.pending(sessionOf({ role: "coordinador", careerId: "c-1" }))).toEqual({ roles: ["docente"], documents_missing: true })
    expect(await service.pending(sessionOf({ role: "coordinador", careerId: "c-2" }))).toEqual({ roles: ["docente"], documents_missing: false })
    for (const role of [null, { role: "docente", careerId: "c-1" }, { role: "administrador", careerId: null }])
      expect(await service.pending(sessionOf(role))).toEqual({ roles: ["docente"], documents_missing: false })
    expect(documentsMissing).toHaveBeenCalledTimes(2)
  })
})
