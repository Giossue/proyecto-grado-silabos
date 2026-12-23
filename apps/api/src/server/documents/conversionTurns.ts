export type Release = () => void

export function createTurns(): (limit: number, signal?: AbortSignal) => Promise<Release> {
  let busy = 0
  const waiting: (() => void)[] = []

  const release = (): Release => {
    let released = false
    return () => {
      if (released) return
      released = true
      busy -= 1
      waiting.shift()?.()
    }
  }

  return (limit, signal) =>
    new Promise((resolve, reject) => {
      const start = (): void => {
        signal?.removeEventListener("abort", abandon)
        busy += 1
        resolve(release())
      }
      const abandon = (): void => {
        const position = waiting.indexOf(start)
        if (position >= 0) waiting.splice(position, 1)
        reject(signal?.reason)
      }
      if (signal?.aborted) return reject(signal.reason)
      if (busy < limit) return start()
      signal?.addEventListener("abort", abandon, { once: true })
      waiting.push(start)
    })
}
