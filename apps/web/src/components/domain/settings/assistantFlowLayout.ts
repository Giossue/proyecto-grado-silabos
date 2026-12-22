import { MarkerType, Position, type Edge, type Node, type NodeHandle } from "@xyflow/react"

export const SETTINGS_NODES = ["asistente", "modelo", "instrucciones", "internet"] as const
export type SettingsNode = (typeof SETTINGS_NODES)[number]
export type FlowNodeId = SettingsNode | "pregunta" | "respuesta" | "fuentes" | "silabo" | "malla" | "documentos"

export type FlowNodeContent = { title: string; detail: string; muted?: boolean }
export type FlowNodeData = FlowNodeContent & {
  id: FlowNodeId
  upright: boolean
  handles: NodeHandle[]
  onOpen?: () => void
}
export type FlowEdgeData = { channel: number }

type Box = { x: number; y: number; width: number; height: number }
type Link = { source: FlowNodeId; target: FlowNodeId; from: Position; to: Position; sourceX?: number; targetX?: number; main?: boolean }
type Plan = { width: number; height: number; padding: number; upright: readonly FlowNodeId[]; boxes: Record<FlowNodeId, Box>; links: Link[] }

const HANDLE = 8
const CHANNEL = 22
const SMALLEST_WIDE_ZOOM = 0.9
const SOURCES: readonly FlowNodeId[] = ["silabo", "malla", "documentos", "internet"]

const box = (x: number, y: number, width: number, height: number): Box => ({ x, y, width, height })
const supply = (source: FlowNodeId, target: FlowNodeId): Link => ({ source, target, from: Position.Bottom, to: Position.Top })
const SUPPLIES: Link[] = [
  supply("asistente", "modelo"),
  supply("asistente", "fuentes"),
  supply("asistente", "instrucciones"),
  supply("fuentes", "silabo"),
  supply("fuentes", "malla"),
  supply("fuentes", "documentos"),
  supply("fuentes", "internet"),
]

const NARROWEST_WIDE = 660
const WIDEST = 960
const WIDE_PADDING = 20

const row = (y: number, height: number, width: number, sizes: number[]): Box[] => {
  const grown = sizes.map((size) => size * (1 + (width / NARROWEST_WIDE - 1) / 2))
  const gap = (width - grown.reduce((total, size) => total + size, 0)) / (sizes.length - 1)

  return grown.map((size, index) => box(grown.slice(0, index).reduce((total, before) => total + before + gap, 0), y, size, height))
}

const widePlan = (width: number): Plan => {
  const [pregunta, asistente, respuesta] = row(0, 68, width, [176, 200, 176]) as [Box, Box, Box]
  const [modelo, fuentes, instrucciones] = row(116, 68, width, [210, 210, 210]) as [Box, Box, Box]
  const [silabo, malla, documentos, internet] = row(232, 120, width, [153, 153, 153, 153]) as [Box, Box, Box, Box]

  return {
    width,
    height: 352,
    padding: WIDE_PADDING,
    upright: SOURCES,
    boxes: { pregunta, asistente, respuesta, modelo, fuentes, instrucciones, silabo, malla, documentos, internet },
    links: [
      { source: "pregunta", target: "asistente", from: Position.Right, to: Position.Left, main: true },
      { source: "asistente", target: "respuesta", from: Position.Right, to: Position.Left, main: true },
      ...SUPPLIES,
    ],
  }
}

const COMPACT: Plan = {
  width: 300,
  height: 804,
  padding: 12,
  upright: ["modelo", "instrucciones", ...SOURCES],
  boxes: {
    pregunta: box(0, 0, 143, 68),
    respuesta: box(157, 0, 143, 68),
    asistente: box(0, 116, 300, 68),
    modelo: box(0, 232, 143, 120),
    instrucciones: box(157, 232, 143, 120),
    fuentes: box(50, 400, 200, 68),
    silabo: box(0, 516, 143, 120),
    malla: box(157, 516, 143, 120),
    documentos: box(0, 684, 143, 120),
    internet: box(157, 684, 143, 120),
  },
  links: [
    { source: "pregunta", target: "asistente", from: Position.Bottom, to: Position.Top, targetX: 71.5, main: true },
    { source: "asistente", target: "respuesta", from: Position.Top, to: Position.Bottom, sourceX: 228.5, main: true },
    ...SUPPLIES,
  ],
}

const handleIdOf = (type: NodeHandle["type"], position: Position): string => `${type}-${position}`

const handleOf = ({ width, height }: Box, type: NodeHandle["type"], position: Position, along?: number): NodeHandle => {
  const x = position === Position.Left ? 0 : position === Position.Right ? width : (along ?? width / 2)
  const y = position === Position.Top ? 0 : position === Position.Bottom ? height : height / 2

  return { id: handleIdOf(type, position), type, position, x: x - HANDLE / 2, y: y - HANDLE / 2, width: HANDLE, height: HANDLE }
}

const scaled = (plan: Plan, scale: number): Plan => ({
  upright: plan.upright,
  padding: plan.padding,
  width: plan.width * scale,
  height: plan.height * scale,
  boxes: Object.fromEntries(Object.entries(plan.boxes).map(([id, { x, y, width, height }]) => [id, box(x * scale, y * scale, width * scale, height * scale)])) as Plan["boxes"],
  links: plan.links.map((link) => ({ ...link, sourceX: link.sourceX && link.sourceX * scale, targetX: link.targetX && link.targetX * scale })),
})

const planFor = (available: number, scale: number): Plan =>
  available === 0 || available >= (NARROWEST_WIDE * scale + WIDE_PADDING * 2) * SMALLEST_WIDE_ZOOM
    ? widePlan(Math.min(WIDEST, Math.max(NARROWEST_WIDE, (available - WIDE_PADDING * 2) / scale)))
    : COMPACT

type FlowOptions = {
  available: number
  textScale: number
  enabled: boolean
  content: Record<FlowNodeId, FlowNodeContent>
  onOpen: (node: SettingsNode) => void
}

export type AssistantFlowLayout = {
  nodes: Node<FlowNodeData>[]
  edges: Edge<FlowEdgeData>[]
  viewport: { x: number; y: number; zoom: number }
  height: number
}

const isSettingsNode = (id: FlowNodeId): id is SettingsNode => (SETTINGS_NODES as readonly FlowNodeId[]).includes(id)

export function assistantFlowLayout({ available, textScale, enabled, content, onOpen }: FlowOptions): AssistantFlowLayout {
  const plan = scaled(planFor(available, textScale), textScale)
  const fullWidth = plan.width + plan.padding * 2
  const zoom = available === 0 ? 1 : Math.min(1, available / fullWidth)
  const handles = new Map<FlowNodeId, Map<string, NodeHandle>>()
  const addHandle = (id: FlowNodeId, handle: NodeHandle): void => {
    const own = handles.get(id) ?? new Map<string, NodeHandle>()
    own.set(handle.id ?? "", handle)
    handles.set(id, own)
  }
  for (const { source, target, from, to, sourceX, targetX } of plan.links) {
    addHandle(source, handleOf(plan.boxes[source], "source", from, sourceX))
    addHandle(target, handleOf(plan.boxes[target], "target", to, targetX))
  }

  const nodes = (Object.keys(plan.boxes) as FlowNodeId[]).map((id): Node<FlowNodeData> => {
    const { x, y, width, height } = plan.boxes[id]
    const own = [...(handles.get(id)?.values() ?? [])]

    return {
      id,
      type: "paso",
      position: { x, y },
      width,
      height,
      handles: own,
      domAttributes: { "aria-roledescription": undefined },
      data: { ...content[id], id, handles: own, upright: plan.upright.includes(id), onOpen: isSettingsNode(id) ? () => onOpen(id) : undefined },
    }
  })

  const edges = plan.links.map(({ source, target, from, to, main }): Edge<FlowEdgeData> => {
    const color = main && enabled ? "var(--primary)" : "var(--muted-foreground)"

    return {
      id: `${source}-${target}`,
      type: "tramo",
      source,
      target,
      sourceHandle: handleIdOf("source", from),
      targetHandle: handleIdOf("target", to),
      data: { channel: CHANNEL * textScale },
      domAttributes: { "aria-hidden": true },
      style: main ? { stroke: color, strokeWidth: 2 } : { stroke: color, strokeWidth: 1.5, strokeDasharray: "5 5", opacity: 0.6 },
      markerEnd: main ? { type: MarkerType.ArrowClosed, color, width: 14, height: 14 } : undefined,
    }
  })

  return {
    nodes,
    edges,
    viewport: { x: Math.max(0, (Math.max(available, fullWidth * zoom) - plan.width * zoom) / 2), y: plan.padding * zoom, zoom },
    height: Math.ceil((plan.height + plan.padding * 2) * zoom),
  }
}
