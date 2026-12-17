"use client"

import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { DeadlineBanner, noProcessNotice, noticeFor, NoticeStrip } from "@/components/domain/DeadlineBanner"
import { pauseNoticeRequests } from "@/lib/pauseNotice"
import { useSignal } from "@/lib/signal"
import { deadlineState, useDeadline } from "@/state/deadline"
import { deadlineBannerHidden } from "@/state/deadlineBannerHidden"

export function RoleDeadlineBanner() {
  const pathname = usePathname()
  const { deadline, audience, noProcess } = useDeadline()
  const pause = deadline?.state === "paused" && audience ? noticeFor(deadline, audience) : null
  const headline = pause?.headline
  const [flash, setFlash] = useState(0)
  const hidden = useSignal(deadlineBannerHidden) > 0
  const banner = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void deadlineState.refresh()
  }, [pathname])

  useEffect(() => {
    if (!headline) return
    return pauseNoticeRequests.subscribe(() => {
      banner.current?.scrollIntoView({ block: "nearest", behavior: "smooth" })
      setFlash((count) => count + 1)
    })
  }, [headline])

  if (hidden) return null
  if (noProcess && audience) return <NoticeStrip notice={noProcessNotice(audience)} data-tour="deadline" />
  if (!deadline || !audience) return null

  return <DeadlineBanner key={flash} ref={banner} deadline={deadline} audience={audience} flashing={flash > 0} data-tour="deadline" />
}
