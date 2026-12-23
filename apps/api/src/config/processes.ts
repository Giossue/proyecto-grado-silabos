export function apiProcesses(env: Record<string, string | undefined> = process.env): number {
  const processes = Number(env.API_PROCESSES ?? 1)
  return Number.isInteger(processes) && processes > 0 ? processes : 1
}
