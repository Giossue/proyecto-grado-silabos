import { LiteParse } from "@llamaindex/liteparse"

/** A page with fewer letters than this has no text of its own and is read with OCR. */
export const MIN_PAGE_LETTERS = 20

/** Most pages read with OCR from one PDF (each one costs seconds in the OCR service). */
export const MAX_OCR_PAGES = 80

/** Most pages read from one PDF; a longer document keeps its first pages (every chunk of text costs a row). */
export const MAX_PAGES = 500

/** Page images go to the OCR service at this resolution; the models were measured at 300 dpi. */
export const OCR_DPI = 300

const HEALTH_SECONDS = 3

export type PdfPages = { pages: string[]; ocrFailed: number[] }

export type PdfReaderSettings = { ocrServerUrl: string }

type Env = Record<string, string | undefined>

export function pdfReaderSettings(env: Env = process.env): PdfReaderSettings {
  return { ocrServerUrl: (env.OCR_SERVER_URL ?? "").replace(/\/+$/, "") }
}

const letters = (text: string): number => (text.match(/\p{L}/gu) ?? []).length

/**
 * LiteParse retries a failing OCR service for a minute or more, so the service is asked first whether it is up:
 * a dead service must cost the document seconds, not minutes.
 */
async function ocrIsUp(url: string): Promise<boolean> {
  try {
    return (await fetch(`${url}/health`, { signal: AbortSignal.timeout(HEALTH_SECONDS * 1000) })).ok
  } catch {
    return false
  }
}

type ReadPage = { pageNum: number; text: string; markdown: string }

function put(read: ReadPage[], pages: ReadPage[]): void {
  for (const page of pages) read[page.pageNum - 1] = page
}

/**
 * Reads every page as Markdown (tables with merged cells come as HTML) with LiteParse, without OCR. Only the pages that have almost no text (a scan)
 * are read again, those alone, with the OCR service (`OCR_SERVER_URL`, PaddleOCR in `apps/ocr`).
 * Without the service, or when it is down, the text pages are kept, the scanned pages come back empty and,
 * when there was a service to ask, they are listed in `ocrFailed`; so are the pages the OCR left without text
 * and the ones past `MAX_OCR_PAGES`.
 */
export async function pdfPageTexts(pdf: Buffer, settings: PdfReaderSettings = pdfReaderSettings()): Promise<PdfPages> {
  const common = { quiet: true, continueOnPageError: true, maxPages: MAX_PAGES, outputFormat: "markdown", imageMode: "off" } as const
  const first = await new LiteParse({ ...common, ocrEnabled: false }).parse(pdf)
  const read: ReadPage[] = []
  put(read, first.pages)
  const result = (ocrFailed: number[]): PdfPages => ({ pages: Array.from(read, (page) => page?.markdown ?? ""), ocrFailed })

  const withoutText = first.pages.filter((page) => letters(page.text) < MIN_PAGE_LETTERS).map((page) => page.pageNum)
  const scanned = withoutText.slice(0, MAX_OCR_PAGES)
  // The pages past the limit are not read either, and the warning must say so.
  const skipped = withoutText.slice(MAX_OCR_PAGES)
  if (scanned.length === 0 || settings.ocrServerUrl === "") return result([])
  if (!(await ocrIsUp(settings.ocrServerUrl))) return result(withoutText)

  try {
    const second = await new LiteParse({
      ...common,
      ocrEnabled: true,
      // LiteParse posts to the address as given, so the endpoint goes in it.
      ocrServerUrl: `${settings.ocrServerUrl}/ocr`,
      ocrLanguage: "es",
      dpi: OCR_DPI,
      targetPages: scanned.join(","),
      // Keep the pages already read when the OCR service fails halfway.
      ocrFailureFatal: false,
    }).parse(pdf)
    put(
      read,
      second.pages.filter((page) => letters(page.text) > letters(read[page.pageNum - 1]?.text ?? "")),
    )
    // LiteParse does not report the pages whose OCR request failed, so a page that is still without text counts as
    // not read (it may also be a blank page; the warning only asks someone to look).
    return result([...scanned.filter((number) => letters(read[number - 1]?.text ?? "") < MIN_PAGE_LETTERS), ...skipped])
  } catch {
    return result(withoutText)
  }
}
