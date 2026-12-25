const COPIES = "document_editor_dynamic_"

/** ONLYOFFICE deja en el equipo una copia de los últimos documentos abiertos: se borra al salir. */
export const forgetEditorDocuments = async (): Promise<void> => {
  if (typeof window === "undefined" || !("caches" in window)) return
  try {
    const names = await window.caches.keys()
    await Promise.all(names.filter((name) => name.startsWith(COPIES)).map((name) => window.caches.delete(name)))
  } catch {
    return
  }
}
