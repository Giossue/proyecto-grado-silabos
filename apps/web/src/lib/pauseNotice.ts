import { signal } from "@/lib/signal"

export const pauseNoticeRequests = signal(0)

export const requestPauseNotice = (): void => {
  pauseNoticeRequests.value += 1
}
