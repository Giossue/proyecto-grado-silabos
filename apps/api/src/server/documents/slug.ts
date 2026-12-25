import { institutionTimezone } from "../shared/clock"
import { ascii } from "../signatures/holderMatcher"

export function strSlug(title: string): string {
  return ascii(title)
    .replace(/_+/gu, "-")
    .replaceAll("@", "-at-")
    .toLowerCase()
    .replace(/[^-\p{L}\p{N}\s]+/gu, "")
    .replace(/[-\s]+/gu, "-")
    .replace(/^-+|(?<!-)-+$/g, "")
}

const STAMP_PARTS = ["year", "month", "day", "hour", "minute", "second"] as const

export function stampOf(moment: number | string): string {
  const date = typeof moment === "number" ? new Date(moment * 1000) : new Date(moment)
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: institutionTimezone(), hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(date)
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "00"
  const [year, month, day, hour, minute, second] = STAMP_PARTS.map(value)
  return `${year}-${month}-${day}-${hour}-${minute}-${second}`
}

export const pathName = (text: string, fallback: string): string => strSlug(text) || fallback
