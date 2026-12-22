import type { Db } from "../../prisma/db"
import { documentReaderOn } from "../operations/systemSettings"
import { aiConfig, type AiConfig } from "./config"
import { documentReaderFor, type DocumentReader } from "./documentReader"
import { uploadedFilesOn } from "./uploadedFiles"

export async function chosenDocumentReader(db: Db, config: AiConfig = aiConfig()): Promise<DocumentReader | null> {
  return documentReaderFor(await documentReaderOn(db), config, uploadedFilesOn())
}
