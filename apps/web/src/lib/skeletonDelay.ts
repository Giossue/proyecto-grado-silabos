export const SKELETON_DELAY_MS = 200

const GRACE_MS = 100

let mounted = 0
let since: number | null = null
let emptiedAt = Number.NEGATIVE_INFINITY

export const skeletonDelay = (): number => {
  if (typeof window === "undefined") return SKELETON_DELAY_MS
  const now = performance.now()
  if (since === null || (mounted === 0 && now - emptiedAt > GRACE_MS && now - since > GRACE_MS)) since = now
  return Math.max(0, SKELETON_DELAY_MS - (now - since))
}

export const holdSkeleton = (): (() => void) => {
  mounted += 1
  return () => {
    mounted -= 1
    if (mounted === 0) emptiedAt = performance.now()
  }
}
