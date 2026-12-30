import type { SupportDocumentType } from "./supportDocuments"
import type { SupportDocumentTypeStore } from "./supportDocumentTypes"
import type { StoredObjectInput, SupportDocumentInput, SupportDocumentWriteStore } from "./supportDocumentWrites"

export type FakeSupportDocuments = {
  careers: string[]
  types: Map<string, SupportDocumentType>
  documents: Map<string, SupportDocumentInput>
  objects: Map<string, StoredObjectInput>
}

export function fakeSupportStore(world: FakeSupportDocuments): SupportDocumentWriteStore & SupportDocumentTypeStore {
  const found = (documents: Map<string, SupportDocumentInput>, typeId: string, careerId: string | null) => [...documents.values()].find((row) => row.typeId === typeId && row.careerId === careerId) ?? null
  return {
    careerActive: async (id) => world.careers.includes(id),
    careerNames: async (id) => ({ faculty: "Ciencias Administrativas", career: id === world.careers[0] ? "Software" : "Turismo" }),
    type: async (id) => world.types.get(id) ?? null,
    typeNameTaken: async (name, exceptId) => [...world.types.values()].some((type) => type.id !== exceptId && type.name.toLowerCase() === name.toLowerCase()),
    async readable(id) {
      const document = world.documents.get(id)
      if (!document) return null
      const { disk, path, name, mime } = world.objects.get(document.objectId)!
      return { id, careerId: document.careerId, title: world.types.get(document.typeId)!.name, originalId: document.objectId, indexed: false, file: { disk, path, name, mime } }
    },
    async transaction(work) {
      const after: (() => unknown)[] = []
      const types = new Map(world.types)
      const documents = new Map(world.documents)
      const objects = new Map(world.objects)
      const result = await work(
        {
          lockType: async (id) => types.get(id) ?? null,
          insertType: async (type) => void types.set(type.id, type),
          updateType: async (type) => void types.set(type.id, type),
          async deleteType(id) {
            if ([...documents.values()].some(({ typeId }) => typeId === id)) throw new Error("documentos_apoyo_tipo_documento_apoyo_id_fk")
            types.delete(id)
          },
          typeDocuments: async (typeId) => [...documents.values()].filter((row) => row.typeId === typeId).map(({ id, objectId }) => ({ id, objectId })),
          lockDocument: async (typeId, careerId) => found(documents, typeId, careerId),
          insertObject: async (row) => void objects.set(row.id, row),
          async insertDocument(row) {
            if (found(documents, row.typeId, row.careerId) !== null) throw new Error("documentos_apoyo_tipo_documento_apoyo_id_carrera_id_unica")
            documents.set(row.id, row)
          },
          replaceFile: async (id, upload) => void documents.set(id, { ...documents.get(id)!, ...upload }),
          deleteDocuments: async (ids) => ids.forEach((id) => documents.delete(id)),
          objects: async (ids) => ids.flatMap((id) => (objects.has(id) ? [{ disk: objects.get(id)!.disk, path: objects.get(id)!.path }] : [])),
          async deleteObjects(ids) {
            if ([...documents.values()].some(({ objectId }) => ids.includes(objectId))) throw new Error("documentos_apoyo_archivo_id_fk")
            ids.forEach((id) => objects.delete(id))
          },
        },
        (callback) => void after.push(callback),
      )
      Object.assign(world, { types, documents, objects })
      for (const callback of after) await callback()
      return result
    },
  }
}
