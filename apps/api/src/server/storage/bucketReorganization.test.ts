// @vitest-environment node
import { describe, expect, it } from "vitest"
import { planBucketReorganization } from "./bucketReorganization"

const CONTEXT = { career: { name: "Software", faculty: "Ciencias Administrativas" }, subject: { name: "Biología" }, parallel: { code: "A" }, scheduled_subject: { period: "ENERO-MAYO 2027" } }
const FALLBACK = { period: "2027", faculty: "", career: "SW", subject: "Biología", parallel: "A" }

describe("planBucketReorganization", () => {
  it("mueve cada archivo a su carpeta con nombres legibles y borra lo que ya no usa nadie", () => {
    const plan = planBucketReorganization({
      files: [
        { id: "word", disk: "private", path: "plantillas/plantilla-2026-12-13-20-31-48.docx" },
        { id: "doc", disk: "private", path: "documentos-apoyo/c1/d1/original.docx" },
        { id: "view", disk: "private", path: "documentos-apoyo/c1/d1/vista.pdf" },
        { id: "same", disk: "private", path: "documentos-apoyo/c1/d2/o9/original.pdf" },
        { id: "rules", disk: "private", path: "documentos-apoyo/c1/d3/original.pdf" },
        { id: "logo", disk: "private", path: "logos/facultades/ciencias/logo-1.png" },
        { id: "pdf", disk: "private", path: "silabos/enero-mayo-2027/sw/biologia-a-revision-1-2026-12-18.pdf" },
      ],
      supportDocuments: [
        { title: "Reglamento", faculty: "Ciencias Administrativas", career: "Software", fileIds: ["doc", "view"] },
        { title: "Reglamento", faculty: "Ciencias Administrativas", career: "Software", fileIds: ["same"] },
        { title: "Reglamento", faculty: "", career: null, fileIds: ["rules"] },
      ],
      exports: [{ fileId: "pdf", revisionNumber: 1, context: CONTEXT, fallback: FALLBACK }],
      bucketKeys: [
        "plantillas/plantilla-2026-12-13-20-31-48.docx",
        "documentos-apoyo/c1/d1/original.docx",
        "documentos-apoyo/c1/d1/vista.pdf",
        "documentos-apoyo/c1/d2/o9/original.pdf",
        "logos/facultades/ciencias/logo-1.png",
        "logos/facultades/ciencias/logo-0.png",
        "logos/facultades/facultad-e2e-x/logo.png",
        "logos/institucion.png",
        "silabos/enero-mayo-2027/sw/biologia-a-revision-1-2026-12-18.pdf",
        "tutoriales/musica.mp3",
        "vistas-previas/abc.pdf",
        "vistas-previas/enero-mayo-2027/ciencias/software/biologia-a/def.pdf",
      ],
    })

    expect(plan.moves).toEqual([
      { id: "doc", from: "documentos-apoyo/c1/d1/original.docx", to: "documentos-apoyo/ciencias-administrativas/software/reglamento/original.docx" },
      { id: "view", from: "documentos-apoyo/c1/d1/vista.pdf", to: "documentos-apoyo/ciencias-administrativas/software/reglamento/vista.pdf" },
      { id: "same", from: "documentos-apoyo/c1/d2/o9/original.pdf", to: "documentos-apoyo/ciencias-administrativas/software/reglamento-2/original.pdf" },
      { id: "rules", from: "documentos-apoyo/c1/d3/original.pdf", to: "documentos-apoyo/institucional/reglamento/original.pdf" },
      { id: "pdf", from: "silabos/enero-mayo-2027/sw/biologia-a-revision-1-2026-12-18.pdf", to: "silabos/enero-mayo-2027/ciencias-administrativas/software/biologia-a.pdf" },
      { id: "word", from: "plantillas/plantilla-2026-12-13-20-31-48.docx", to: "formato-silabo/plantilla-2026-12-13-20-31-48.docx" },
    ])
    expect(plan.removedKeys).toEqual(["logos/facultades/ciencias/logo-0.png", "logos/facultades/facultad-e2e-x/logo.png", "vistas-previas/abc.pdf"])
  })

  it("si un sílabo se aprobó más de una vez, conserva todos sus PDF oficiales: el primero con su nombre y los siguientes con -2, -3", () => {
    const plan = planBucketReorganization({
      files: [
        { id: "second", disk: "private", path: "silabos/p/sw/biologia-a-revision-2-y.pdf" },
        { id: "first", disk: "private", path: "silabos/p/sw/biologia-a-revision-1-x.pdf" },
      ],
      supportDocuments: [],
      exports: [
        { fileId: "second", revisionNumber: 2, context: CONTEXT, fallback: FALLBACK },
        { fileId: "first", revisionNumber: 1, context: CONTEXT, fallback: FALLBACK },
      ],
      bucketKeys: ["silabos/p/sw/biologia-a-revision-1-x.pdf", "silabos/p/sw/biologia-a-revision-2-y.pdf"],
    })

    expect(plan.moves).toEqual([
      { id: "first", from: "silabos/p/sw/biologia-a-revision-1-x.pdf", to: "silabos/enero-mayo-2027/ciencias-administrativas/software/biologia-a.pdf" },
      { id: "second", from: "silabos/p/sw/biologia-a-revision-2-y.pdf", to: "silabos/enero-mayo-2027/ciencias-administrativas/software/biologia-a-2.pdf" },
    ])
    expect(plan.removedKeys).toEqual([])
  })
})
