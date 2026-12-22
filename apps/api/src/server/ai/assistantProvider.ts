import type { Db } from "../../prisma/db"
import { assistantProviderOn } from "../operations/systemSettings"
import { aiConfig, withProvider, type AiConfig } from "./config"
import { documentReaderFor, type DocumentReader } from "./documentReader"
import { uploadedFilesOn } from "./uploadedFiles"

export async function assistantConfigOn(db: Db): Promise<AiConfig> {
  return withProvider(aiConfig(), await assistantProviderOn(db))
}

export async function assistantDocumentReaderOn(db: Db): Promise<DocumentReader | null> {
  return documentReaderFor(await assistantConfigOn(db), uploadedFilesOn())
}
