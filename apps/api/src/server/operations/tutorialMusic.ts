import { binaryFileResponse } from "../files/binaryFileResponse"
import { storageWriter } from "../http/storageWriter"
import { storedFile } from "../storage/fileSource"

const DISK = "private"

/**
 * La música de los tutoriales vive en el almacenamiento y no en el repositorio, que es público: su licencia no permite
 * publicarla ahí. Ningún registro de la base la nombra; se sube a mano a esta ruta.
 */
export const TUTORIALS_FOLDER = "tutoriales/"
export const TUTORIAL_MUSIC_PATH = `${TUTORIALS_FOLDER}musica.mp3`

/** Sin el archivo responde 204: los tutoriales suenan solo con sus efectos. */
export async function tutorialMusic(request: Request): Promise<Response> {
  const storage = storageWriter()
  if ((await storage.stat(DISK, TUTORIAL_MUSIC_PATH)) === null) return new Response(null, { status: 204, headers: { "Cache-Control": "no-store, private" } })
  return binaryFileResponse(request, storedFile(storage, DISK, TUTORIAL_MUSIC_PATH), { "Content-Type": "audio/mpeg", "Cache-Control": "max-age=86400, private" })
}
