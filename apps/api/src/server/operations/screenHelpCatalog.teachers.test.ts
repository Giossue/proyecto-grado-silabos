// @vitest-environment node
import { describe, expect, it } from "vitest"
import catalog from "./screenHelpCatalog.json"

describe("screen help about the career project of a subject", () => {
  it("names the preview and save buttons as the screen does", () => {
    const text = JSON.stringify(catalog)
    expect(text).toContain("Pulse «Guardar información» antes de salir")
    expect(text).not.toMatch(/El ojo muestra cómo recibirá|Guardar proyecto de carrera/)
  })
})

describe("screen help about career teachers", () => {
  it("explains deactivating and reactivating, never removing from the career", () => {
    const texts = [...JSON.stringify(catalog).matchAll(/Pulse un docente[^"]*/g)].map(([text]) => text)
    expect(texts).toHaveLength(2)
    for (const text of texts) {
      expect(text).toContain("desactivarlo o reactivarlo")
      expect(text).toContain("«Inactivo»")
      expect(text).not.toMatch(/quitar/i)
    }
  })
})

const CAREER_PROJECT_SCREENS = [
  "/coordinacion/proyecto-carrera",
  "/admin/carreras/:career/proyecto-carrera",
  "/coordinacion/proyecto-carrera/:malla/:subject",
  "/admin/carreras/:career/proyecto-carrera/:malla/:subject",
] as const

describe("screen help about who fills each field", () => {
  it("never names removed controls in the template or the career project", () => {
    for (const path of ["/admin/plantilla", ...CAREER_PROJECT_SCREENS] as const) {
      expect(JSON.stringify(catalog[path])).not.toMatch(/editable|Se puede editar|Acciones masivas|Restaurar texto original|El docente puede editar este texto|El docente llena esta tabla|Usar el texto de la plantilla|Que lo escriba el docente|«Elegir una» o/i)
    }
  })

  it("describes the two choices of «¿Quién lo llena?» on the template screen", () => {
    const text = JSON.stringify(catalog["/admin/plantilla"])
    for (const name of ["«¿Quién lo llena?»", "«Nadie (texto fijo)»", "«Docente»"]) expect(text).toContain(name)
  })
})

describe("screen help about «El docente puede editar» and the options", () => {
  it("explains the switch and the options on the career project of a subject, without undecided fields or spaces", () => {
    for (const path of ["/coordinacion/proyecto-carrera/:malla/:subject", "/admin/carreras/:career/proyecto-carrera/:malla/:subject"] as const) {
      const text = catalog[path].content
      for (const part of ["«El docente puede editar»", "«Elegir una»", "«Elegir varias»"]) expect(text, part).toContain(part)
    }
    for (const path of CAREER_PROJECT_SCREENS) expect(JSON.stringify(catalog[path])).not.toMatch(/Sin definir|Texto libre|tuerca|estén todos definidos|Todo debe estar completo|Complete todo/)
  })

  it("tells the teacher that objectives and outcomes go one per entry, as many outcomes as objectives, copied to the units", () => {
    const text = catalog["/docente/mis-silabos/:syllabus"].content
    for (const part of ["uno por entrada", "tantos resultados como objetivos", "punto 6"]) expect(text, part).toContain(part)
  })

  it("tells the teacher how to paste an option with «Opciones», not the removed «Insertar opción»", () => {
    const text = catalog["/docente/mis-silabos/:syllabus"].content
    expect(text).toContain("pulse «Opciones»")
    expect(text).not.toContain("Insertar opción")
  })
})

describe("screen help about what the teacher assistant may read", () => {
  it("explains the per-field switch, that changing it needs the period paused and what is never read", () => {
    const text = catalog["/admin/plantilla"].content
    expect(text).not.toContain("«Lo que lee la IA»")
    for (const part of ["«La IA puede leerlo»", "o para cambiar lo que lee la IA, pause el proceso de sílabos", "se guarda al instante", "estudiantes con discapacidad", "Un campo nuevo empieza apagado"]) expect(text).toContain(part)
  })

  it("names the general switch of the teacher assistant on the system settings screen", () => {
    expect(catalog["/admin/configuracion/sistema"].content).toContain("«Asistente del docente»")
    expect(catalog["/admin/configuracion/sistema"].content).toContain("apagado")
    expect(catalog["/admin/configuracion/sistema"].content).toContain("«Páginas confiables»")
  })

  it("never names the removed template assistant", () => {
    for (const [screen, entry] of Object.entries(catalog)) expect(entry.content, screen).not.toMatch(/asistente de (la )?plantilla|Asistente IA.*plantilla/i)
  })
})

describe("screen help about the assistant on the teacher syllabus", () => {
  it("explains the panel as the screen names it, what each button does, its limits and its notice", () => {
    const text = catalog["/docente/mis-silabos/:syllabus"].content
    for (const part of [
      "Si Administración lo activa", "arriba verá el botón «Asistente IA», que abre una ventana a la derecha", "cópielo y péguelo", "ordenado en listas", "Al asistente se envía", "discapacidad", "no reconoce los nombres escritos dentro de un texto", "«Nuevo chat»",
      "datos personales", "revíselas", "no escribe en su sílabo ni lo envía", "páginas confiables", "solo en esas páginas", "no busca en la biblioteca", "tal como los ve en pantalla",
      "Los números entre corchetes muestran de qué página sale cada idea", "pase el cursor sobre uno para ver esa página", "«3 páginas web»",
    ]) expect(text, part).toContain(part)
    for (const gone of ["DeepSeek", "«Usar»", "«Descartar»", "«Copiar»", "en qué se basó", "junto a «Vista previa» verá", "pedidos al día", "no busca en internet", "dice de cuál sacó cada idea", "abajo a la derecha", "el botón «Asistente»", "abre a un lado"]) expect(text, gone).not.toContain(gone)
  })

  it("keeps what the screen already explained", () => {
    const text = catalog["/docente/mis-silabos/:syllabus"].content
    for (const part of ["Los campos con asterisco son suyos", "Todo se guarda solo mientras escribe", "pulse «Enviar»"]) expect(text, part).toContain(part)
  })
})
