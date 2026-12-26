import { createRequire } from "node:module"
import { join } from "node:path"
import { Worker } from "node:worker_threads"

const LIMIT_MS = 30_000

const COUNT = `
const { parentPort, workerData } = require("node:worker_threads")
const { PDFDocument } = require(workerData.library)
PDFDocument.load(workerData.pdf, { ignoreEncryption: true, updateMetadata: false }).then((pdf) => parentPort.postMessage(pdf.getPageCount()))
`

/** Un PDF pequeño puede pesar gigabytes al abrirlo: se cuenta en un hilo aparte, con memoria y tiempo límite. */
export function pdfPageCount(pdf: Uint8Array): Promise<number> {
  const library = createRequire(join(process.cwd(), "package.json")).resolve("pdf-lib")
  const worker = new Worker(COUNT, { eval: true, workerData: { library, pdf }, resourceLimits: { maxOldGenerationSizeMb: 512 } })
  return new Promise<number>((resolve, reject) => {
    setTimeout(() => reject(new Error("El PDF tarda demasiado en abrirse.")), LIMIT_MS).unref()
    worker.once("message", (pages: number) => resolve(pages))
    worker.once("error", reject)
    worker.once("exit", () => reject(new Error("No se pudo abrir el PDF.")))
  }).finally(() => void worker.terminate())
}
