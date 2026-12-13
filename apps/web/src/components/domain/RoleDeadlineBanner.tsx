"use client"

import { usePathname } from "next/navigation"
import { useEffect } from "react"
import { toast } from "sonner"
import { DeadlineBanner, noProcessNotice, noticeFor, NoticeStrip } from "@/components/domain/DeadlineBanner"
import { pauseNoticeRequests } from "@/lib/pauseNotice"
import { deadlineState, useDeadline } from "@/state/deadline"

export function RoleDeadlineBanner() {
  const pathname = usePathname()
  const { deadline, audience, noProcess } = useDeadline()
  const pause = deadline?.state === "paused" && audience ? noticeFor(deadline, audience) : null
  const headline = pause?.headline
  const detail = pause?.detail

  useEffect(() => {
    void deadlineState.refresh()
  }, [pathname])

  useEffect(() => {
    if (!headline) return
    return pauseNoticeRequests.subscribe(() => {
      toast.info(headline, { id: "pause-notice", description: detail ?? undefined })
    })
  }, [headline, detail])

  if (noProcess && audience) return <NoticeStrip notice={noProcessNotice(audience)} data-tour="deadline" />
  if (!deadline || !audience) return null

  return <DeadlineBanner deadline={deadline} audience={audience} data-tour="deadline" />
}
