import { execFile } from "node:child_process"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"

export type PdfInfo = (file: string) => Promise<string>

type Failure = { code?: unknown; stderr?: unknown }

const LIMIT_MS = 10_000

const pdfinfo: PdfInfo = async (file) => (await promisify(execFile)("pdfinfo", [file], { timeout: LIMIT_MS })).stdout

const needsPassword = ({ stderr }: Failure): boolean => String(stderr ?? "").includes("Incorrect password")

export async function pdfOpens(pdf: Buffer, info: PdfInfo = pdfinfo): Promise<boolean> {
  let folder: string | null = null
  try {
    folder = await mkdtemp(join(tmpdir(), "documento-"))
    const file = join(folder, "documento.pdf")
    await writeFile(file, pdf, { mode: 0o600 })
    return /^Pages:\s+[1-9]/m.test(await info(file))
  } catch (error) {
    if (typeof (error as Failure).code === "number") return needsPassword(error as Failure)
    console.warn("No se pudo comprobar si el PDF se abre.", { error: error instanceof Error ? error.message : String(error) })
    return true
  } finally {
    if (folder !== null) await rm(folder, { recursive: true, force: true }).catch(() => undefined)
  }
}
