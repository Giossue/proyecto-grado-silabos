import type { QueryKey } from "@tanstack/react-query"
import { ApiError } from "@/api/client"
import { askPurge, PurgeCancelled } from "@/lib/purgeNotice"
import { getQueryClient } from "@/lib/queryClient"

const CHANGED_MEANWHILE = "cambio_simultaneo"

export type EditedVersion = { version?: string; reemplazar?: true }

const changedMeanwhile = (reason: unknown): reason is ApiError => reason instanceof ApiError && reason.status === 409 && reason.payload.code === CHANGED_MEANWHILE

export async function withReplaceConfirmation<T>(version: string | undefined, stale: QueryKey, send: (edited: EditedVersion) => Promise<T>): Promise<T> {
  try {
    return await send(version === undefined ? {} : { version })
  } catch (reason) {
    if (!changedMeanwhile(reason)) throw reason
    if (await askPurge(reason.message)) return send({ reemplazar: true })
    void getQueryClient().invalidateQueries({ queryKey: stale })
    throw new PurgeCancelled()
  }
}
