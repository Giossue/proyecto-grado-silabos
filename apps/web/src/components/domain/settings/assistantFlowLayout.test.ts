import { describe, expect, it, vi } from "vitest"
import { assistantFlowLayout, type FlowNodeContent, type FlowNodeId } from "@/components/domain/settings/assistantFlowLayout"

const IDS: FlowNodeId[] = ["pregunta", "asistente", "respuesta", "modelo", "instrucciones", "fuentes", "silabo", "malla", "documentos", "internet"]
const content = Object.fromEntries(IDS.map((id) => [id, { title: id, detail: "" }])) as Record<FlowNodeId, FlowNodeContent>
const layout = (available: number, textScale = 1, enabled = true) => assistantFlowLayout({ available, textScale, enabled, content, onOpen: vi.fn() })
const boxOf = (result: ReturnType<typeof layout>, id: FlowNodeId) => {
  const node = result.nodes.find((item) => item.id === id)!
  return { left: node.position.x, top: node.position.y, right: node.position.x + node.width!, bottom: node.position.y + node.height! }
}

describe("assistantFlowLayout", () => {
  it.each([0, 340, 390, 520, 600, 675, 1100])("con %i px de ancho entran los diez nodos sin encimarse", (available) => {
    const result = layout(available)
    const boxes = IDS.map((id) => boxOf(result, id))

    expect(result.nodes).toHaveLength(10)
    boxes.forEach((one, index) => {
      boxes.slice(index + 1).forEach((other) => expect(one.right <= other.left || other.right <= one.left || one.bottom <= other.top || other.bottom <= one.top).toBe(true))
      if (available > 0) {
        expect(result.viewport.x + one.left * result.viewport.zoom).toBeGreaterThanOrEqual(0)
        expect(result.viewport.x + one.right * result.viewport.zoom).toBeLessThanOrEqual(available + 0.001)
      }
      expect(result.viewport.y + one.bottom * result.viewport.zoom).toBeLessThanOrEqual(result.height)
    })
  })

  it("en ancho va en tres filas y en angosto apila las fuentes de dos en dos, sin letra diminuta", () => {
    const wide = layout(675)
    expect(new Set(["silabo", "malla", "documentos", "internet"].map((id) => boxOf(wide, id as FlowNodeId).top)).size).toBe(1)
    const compact = layout(390)
    expect(boxOf(compact, "documentos").top).toBeGreaterThan(boxOf(compact, "silabo").bottom)
    expect(compact.viewport.zoom).toBe(1)
    for (const available of [340, 560, 629, 638, 675]) expect(layout(available).viewport.zoom).toBeGreaterThanOrEqual(0.88)
  })

  it("con más ancho los nodos se separan y crecen, sin pasar del tope", () => {
    const [narrow, broad, widest] = [layout(700), layout(1000), layout(1400)]
    expect(boxOf(broad, "internet").right).toBeCloseTo(960)
    expect(boxOf(broad, "asistente").left - boxOf(broad, "pregunta").right).toBeGreaterThan(boxOf(narrow, "asistente").left - boxOf(narrow, "pregunta").right)
    expect(boxOf(widest, "internet").right).toBeCloseTo(960)
    expect(widest.viewport.x).toBeCloseTo(220)
  })

  it("con la letra agrandada los nodos crecen con ella y pasa antes a la forma angosta", () => {
    expect(boxOf(layout(1030, 1.5), "pregunta").bottom).toBe(boxOf(layout(1030), "pregunta").bottom * 1.5)
    expect(boxOf(layout(675, 1.5), "documentos").top).toBeGreaterThan(boxOf(layout(675, 1.5), "silabo").bottom)
  })

  it("cada conexión sale y llega a un punto que existe en su nodo", () => {
    for (const result of [layout(675), layout(390)]) {
      const handles = (id: string) => result.nodes.find((node) => node.id === id)!.handles!.map((handle) => handle.id)
      expect(result.edges).toHaveLength(9)
      for (const edge of result.edges) {
        expect(handles(edge.source)).toContain(edge.sourceHandle)
        expect(handles(edge.target)).toContain(edge.targetHandle)
      }
    }
  })

  it("el recorrido principal se pinta solo con el asistente activado", () => {
    const color = (enabled: boolean) => layout(675, 1, enabled).edges.find((edge) => edge.id === "pregunta-asistente")!.style!.stroke
    expect(color(true)).toBe("var(--primary)")
    expect(color(false)).toBe("var(--muted-foreground)")
  })
})
