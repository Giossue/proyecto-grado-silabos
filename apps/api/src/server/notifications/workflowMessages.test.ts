import { describe, expect, it } from "vitest"
import { assignedNotice, backToDraftNotice, openedNotice, removedNotice, restartedNotice, templateChangedNotice, workflowMessage } from "./workflowMessages"

describe("workflow messages in the review order", () => {
  it("say in the title what to do, and in the message on which syllabus and why", () => {
    expect(workflowMessage("silabo.enviado", "Biología")).toEqual(["Sílabo por revisar", "Biología. El docente lo envió."])
    expect(workflowMessage("silabo.reenviado_coordinacion", "Biología")).toEqual(["Sílabo por revisar", "Biología. El docente lo corrigió."])
    expect(workflowMessage("coordinacion.aprobado", "Biología")).toEqual(["Sílabo por revisar", "Biología. Coordinación lo aprobó; falta revisar la bibliografía."])
    expect(workflowMessage("silabo.pendiente_firma", "Biología")).toEqual(["Sílabo por firmar", "Biología. Coordinación y Biblioteca ya lo aprobaron; falta su firma."])
    expect(workflowMessage("silabo.aprobado", "Biología")).toEqual(["Sílabo aprobado", "Biología. Ya puede descargar el PDF."])
    expect(workflowMessage("documento.exportacion_fallida", "Biología")).toEqual(["PDF no generado", "Biología. Revise el servicio de documentos."])
  })

  it("name who asked for the correction", () => {
    expect(workflowMessage("silabo.correccion_solicitada", "Biología", "Coordinación")).toEqual(["Sílabo por corregir", "Biología. Coordinación solicitó una corrección."])
    expect(workflowMessage("silabo.correccion_solicitada", "Biología", "Biblioteca")[1]).toBe("Biología. Biblioteca solicitó una corrección.")
  })

  it("need a syllabus and a known event", () => {
    expect(() => workflowMessage("silabo.enviado", null)).toThrow("El aviso necesita un sílabo.")
    expect(() => workflowMessage("otro", "Biología")).toThrow("Tipo de notificación interna no soportado.")
  })
})

describe("avisos de sílabos por elaborar", () => {
  it("dicen cuántos o cuál, y hasta cuándo", () => {
    expect(openedNotice(1, "19 de febrero de 2027")).toEqual(["Sílabo por elaborar", "Tiene un sílabo por elaborar. La entrega vence el 19 de febrero de 2027."])
    expect(openedNotice(3, "19 de febrero de 2027")).toEqual(["Sílabos por elaborar", "Tiene 3 sílabos por elaborar. La entrega vence el 19 de febrero de 2027."])
    expect(assignedNotice("Redes", "A", "19 de febrero de 2027")).toEqual(["Sílabo por elaborar", "Redes, paralelo A. La entrega vence el 19 de febrero de 2027."])
  })

  it("dicen por qué empieza de nuevo, y no lo piden otra vez si el sílabo ya no hace falta", () => {
    expect(workflowMessage("silabo.eliminado", "Redes")).toEqual(["Sílabo por elaborar", "Redes. Empieza de nuevo porque Coordinación lo reinició; se eliminó el contenido anterior."])
    expect(restartedNotice(["Redes", "Inglés"], 2, "cambió el periodo académico")).toEqual([
      "Sílabos por elaborar",
      "Redes e Inglés. Empiezan de nuevo porque cambió el periodo académico; se eliminó el contenido anterior.",
    ])
    expect(removedNotice(["Redes"], 1, "la materia dejó de generar sílabo")).toEqual(["Proceso de sílabos", "Se eliminó el sílabo de Redes porque la materia dejó de generar sílabo."])
  })
})

describe("avisos de sílabos por corregir", () => {
  it("dicen que volvió a borrador por un cambio de la malla, uno o varios", () => {
    expect(workflowMessage("silabo.devuelto_borrador", "Redes")).toEqual(["Sílabo por corregir", "Redes. Volvió a borrador porque cambiaron datos de la malla; se conservó su contenido."])
    expect(backToDraftNotice(["Redes", "Bases"])).toEqual(["Sílabos por corregir", "Redes y Bases. Volvieron a borrador porque cambiaron datos de la malla; se conservó su contenido."])
  })

  it("dicen qué le pasó a su sílabo cuando cambia la plantilla", () => {
    expect(templateChangedNotice([{ subject: "Redes", returned: true, lost: true }])).toEqual([
      "Sílabo por corregir",
      "Redes. Volvió a borrador porque cambió la plantilla; perdió respuestas que el formulario nuevo ya no acepta.",
    ])
    expect(templateChangedNotice([{ subject: "Redes", returned: true, lost: false }])[1]).toBe("Redes. Volvió a borrador porque cambió la plantilla; se conservó su contenido.")
    expect(templateChangedNotice([{ subject: "Redes", returned: false, lost: true }])[1]).toBe("Redes. Cambió la plantilla y perdió respuestas que el formulario nuevo ya no acepta.")
  })

  it("juntan en un aviso los sílabos del mismo docente", () => {
    expect(
      templateChangedNotice([
        { subject: "Redes", returned: true, lost: true },
        { subject: "Bases", returned: false, lost: true },
        { subject: "Cálculo", returned: true, lost: false },
      ]),
    ).toEqual(["Sílabos por corregir", "Cambió la plantilla. Volvieron a borrador: Redes y Cálculo. Perdieron respuestas que el formulario nuevo ya no acepta: Redes y Bases."])
    expect(templateChangedNotice([{ subject: "Redes", returned: true, lost: false }, { subject: "Bases", returned: false, lost: true }])[1]).toBe(
      "Cambió la plantilla. Volvió a borrador: Redes. Perdió respuestas que el formulario nuevo ya no acepta: Bases.",
    )
  })
})
