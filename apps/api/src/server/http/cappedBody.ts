/** El texto de una respuesta ajena, o nulo si pasa del límite: deja de recibirla en ese momento. */
export async function cappedBody(response: Response, maxBytes: number): Promise<string | null> {
  const parts: Uint8Array[] = []
  let size = 0
  for await (const part of (response.body ?? []) as unknown as AsyncIterable<Uint8Array>) {
    size += part.byteLength
    if (size > maxBytes) return null
    parts.push(part)
  }
  return Buffer.concat(parts).toString("utf8")
}
