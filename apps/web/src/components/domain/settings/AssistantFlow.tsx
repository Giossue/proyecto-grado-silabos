"use client"

import "@xyflow/react/dist/style.css"
import { Background, BaseEdge, getSmoothStepPath, Handle, Position, ReactFlow, type Edge, type EdgeProps, type EdgeTypes, type Node, type NodeProps, type NodeTypes } from "@xyflow/react"
import { BookOpen, Bot, FileText, Globe, Library, ListChecks, MessageCircleQuestionMark, MessageSquareText, Network, Pencil, Sparkles, type LucideIcon } from "lucide-react"
import { useLayoutEffect, useRef, useState } from "react"
import { assistantFlowLayout, type FlowEdgeData, type FlowNodeContent, type FlowNodeData, type FlowNodeId, type SettingsNode } from "@/components/domain/settings/assistantFlowLayout"
import { useAccessibility } from "@/composables/useAccessibility"
import { cn } from "@/lib/utils"

export const FLOW_ICONS: Record<FlowNodeId, LucideIcon> = {
  pregunta: MessageCircleQuestionMark,
  asistente: Bot,
  respuesta: MessageSquareText,
  modelo: Sparkles,
  instrucciones: ListChecks,
  fuentes: Library,
  silabo: FileText,
  malla: Network,
  documentos: BookOpen,
  internet: Globe,
}

function StepNode({ data }: NodeProps<Node<FlowNodeData>>) {
  const { id, title, detail, muted, upright, selected, handles, onOpen } = data
  const Icon = FLOW_ICONS[id]
  const className = cn(
    "relative flex size-full items-center gap-2.5 rounded-xl border p-3 text-card-foreground",
    upright ? "flex-col justify-center gap-1.5 text-center" : "text-left",
    onOpen ? "pointer-events-auto cursor-pointer bg-card outline-hidden hover:bg-accent focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" : "border-transparent bg-muted",
    selected && "border-primary ring-2 ring-primary/30",
  )
  const content = (
    <>
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", selected ? "bg-primary text-primary-foreground" : onOpen ? "bg-primary/10 text-primary" : "bg-card text-muted-foreground", muted && !selected && "bg-muted text-muted-foreground")}>
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className={cn("flex min-w-0 flex-col", upright ? "w-full" : "flex-1")}>
        <span className="truncate text-sm font-semibold">{title}</span>
        <span className="truncate text-xs text-muted-foreground">{detail}</span>
      </span>
      {onOpen ? <Pencil className={cn("size-3.5 shrink-0 text-muted-foreground", upright && "absolute top-2.5 right-2.5")} aria-hidden="true" /> : null}
    </>
  )

  return (
    <>
      {onOpen ? (
        <button type="button" data-flow-node={id} aria-pressed={selected} onClick={onOpen} className={className}>
          {content}
        </button>
      ) : (
        <div data-flow-node={id} className={className}>
          {content}
        </div>
      )}
      {handles.map((handle) => (
        <Handle
          key={handle.id}
          id={handle.id ?? undefined}
          type={handle.type}
          position={handle.position}
          isConnectable={false}
          aria-hidden="true"
          className="size-2! border-muted-foreground! bg-card!"
          style={handle.position === Position.Top || handle.position === Position.Bottom ? { left: handle.x + (handle.width ?? 0) / 2 } : undefined}
        />
      ))}
    </>
  )
}

function StepEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, style, markerEnd }: EdgeProps<Edge<FlowEdgeData>>) {
  const [path] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 10,
    offset: 0,
    centerY: sourcePosition === Position.Bottom && data ? targetY - data.channel : undefined,
  })

  return <BaseEdge id={id} path={path} style={style} markerEnd={markerEnd} />
}

const nodeTypes: NodeTypes = { paso: StepNode }
const edgeTypes: EdgeTypes = { tramo: StepEdge }

type AssistantFlowProps = {
  enabled: boolean
  selected: SettingsNode
  content: Record<FlowNodeId, FlowNodeContent>
  onOpen: (node: SettingsNode) => void
}

export function AssistantFlow({ enabled, selected, content, onOpen }: AssistantFlowProps) {
  const frame = useRef<HTMLDivElement>(null)
  const [available, setAvailable] = useState(0)
  const textScale = useAccessibility().settings.fontScale
  const { nodes, edges, viewport, height } = assistantFlowLayout({ available, textScale, enabled, selected, content, onOpen })

  useLayoutEffect(() => {
    const element = frame.current
    if (!element) return
    if (element.clientWidth > 0) setAvailable(element.clientWidth)
    const observer = new ResizeObserver(() => setAvailable(element.clientWidth))
    observer.observe(element)

    return () => observer.disconnect()
  }, [])

  return (
    <div ref={frame} role="group" aria-label="Cómo trabaja el asistente" data-assistant-flow="" className="min-w-0 overflow-hidden rounded-xl border bg-background" style={{ height }}>
      <ReactFlow
        id="asistente-docente"
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        viewport={viewport}
        minZoom={0.1}
        maxZoom={1}
        panOnDrag={false}
        panOnScroll={false}
        zoomOnScroll={false}
        zoomOnPinch={false}
        zoomOnDoubleClick={false}
        preventScrolling={false}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        disableKeyboardA11y
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={18} size={1.5} color="var(--border)" />
      </ReactFlow>
    </div>
  )
}
