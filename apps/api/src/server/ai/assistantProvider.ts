import type { Db } from "../../prisma/db"
import { assistantChoiceOn } from "../operations/systemSettings"
import { aiConfig, type AiConfig } from "./config"
import { documentReaderFor, type DocumentReader } from "./documentReader"
import { uploadedFilesOn } from "./uploadedFiles"

export async function assistantConfigOn(db: Db): Promise<AiConfig> {
  return aiConfig(process.env, await assistantChoiceOn(db))
}

export async function assistantDocumentReaderOn(db: Db): Promise<DocumentReader | null> {
  return documentReaderFor(await assistantConfigOn(db), uploadedFilesOn())
}
