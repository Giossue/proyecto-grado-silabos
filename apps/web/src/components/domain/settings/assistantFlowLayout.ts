import type { LucideIcon } from "lucide-react"
import { MarkerType, Position, type Edge, type Node, type NodeHandle } from "@xyflow/react"

/** Los lugares del dibujo. Cada flujo pone en ellos sus propios pasos. */
export const FLOW_SLOTS = ["entrada", "agente", "salida", "modelo", "centro", "instrucciones", "primera", "segunda", "tercera", "cuarta"] as const
export type FlowSlot = (typeof FLOW_SLOTS)[number]

export type FlowStep = { id: string; icon: LucideIcon; title: string; detail: string; muted?: boolean; onOpen?: () => void }
export type FlowNodeData = FlowStep & { upright: boolean; handles: NodeHandle[] }
export type FlowEdgeData = { channel: number }

type Box = { x: number; y: number; width: number; height: number }
type Link = { source: FlowSlot; target: FlowSlot; from: Position; to: Position; sourceX?: number; targetX?: number; main?: boolean }
type Plan = { width: number; height: number; padding: number; upright: readonly FlowSlot[]; boxes: Record<FlowSlot, Box>; links: Link[] }

const HANDLE = 8
const CHANNEL = 22
const SMALLEST_WIDE_ZOOM = 0.9
const SOURCES: readonly FlowSlot[] = ["primera", "segunda", "tercera", "cuarta"]

const box = (x: number, y: number, width: number, height: number): Box => ({ x, y, width, height })
const supply = (source: FlowSlot, target: FlowSlot): Link => ({ source, target, from: Position.Bottom, to: Position.Top })
const SUPPLIES: Link[] = [
  supply("agente", "modelo"),
  supply("agente", "centro"),
  supply("agente", "instrucciones"),
  supply("centro", "primera"),
  supply("centro", "segunda"),
  supply("centro", "tercera"),
  supply("centro", "cuarta"),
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
  const [entrada, agente, salida] = row(0, 68, width, [176, 200, 176]) as [Box, Box, Box]
  const [modelo, centro, instrucciones] = row(116, 68, width, [210, 210, 210]) as [Box, Box, Box]
  const [primera, segunda, tercera, cuarta] = row(232, 120, width, [153, 153, 153, 153]) as [Box, Box, Box, Box]

  return {
    width,
    height: 352,
    padding: WIDE_PADDING,
    upright: SOURCES,
    boxes: { entrada, agente, salida, modelo, centro, instrucciones, primera, segunda, tercera, cuarta },
    links: [
      { source: "entrada", target: "agente", from: Position.Right, to: Position.Left, main: true },
      { source: "agente", target: "salida", from: Position.Right, to: Position.Left, main: true },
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
    entrada: box(0, 0, 143, 68),
    salida: box(157, 0, 143, 68),
    agente: box(0, 116, 300, 68),
    modelo: box(0, 232, 143, 120),
    instrucciones: box(157, 232, 143, 120),
    centro: box(50, 400, 200, 68),
    primera: box(0, 516, 143, 120),
    segunda: box(157, 516, 143, 120),
    tercera: box(0, 684, 143, 120),
    cuarta: box(157, 684, 143, 120),
  },
  links: [
    { source: "entrada", target: "agente", from: Position.Bottom, to: Position.Top, targetX: 71.5, main: true },
    { source: "agente", target: "salida", from: Position.Top, to: Position.Bottom, sourceX: 228.5, main: true },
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
  active: boolean
  steps: Record<FlowSlot, FlowStep>
}

export type AssistantFlowLayout = {
  nodes: Node<FlowNodeData>[]
  edges: Edge<FlowEdgeData>[]
  viewport: { x: number; y: number; zoom: number }
  height: number
}

export function assistantFlowLayout({ available, textScale, active, steps }: FlowOptions): AssistantFlowLayout {
  const plan = scaled(planFor(available, textScale), textScale)
  const fullWidth = plan.width + plan.padding * 2
  const zoom = available === 0 ? 1 : Math.min(1, available / fullWidth)
  const handles = new Map<FlowSlot, Map<string, NodeHandle>>()
  const addHandle = (id: FlowSlot, handle: NodeHandle): void => {
    const own = handles.get(id) ?? new Map<string, NodeHandle>()
    own.set(handle.id ?? "", handle)
    handles.set(id, own)
  }
  for (const { source, target, from, to, sourceX, targetX } of plan.links) {
    addHandle(source, handleOf(plan.boxes[source], "source", from, sourceX))
    addHandle(target, handleOf(plan.boxes[target], "target", to, targetX))
  }

  const nodes = (Object.keys(plan.boxes) as FlowSlot[]).map((id): Node<FlowNodeData> => {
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
      data: { ...steps[id], handles: own, upright: plan.upright.includes(id) },
    }
  })

  const edges = plan.links.map(({ source, target, from, to, main }): Edge<FlowEdgeData> => {
    const color = main && active ? "var(--primary)" : "var(--muted-foreground)"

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
