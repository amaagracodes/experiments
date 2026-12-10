"use client";
import { useMemo } from "react";
import { Background, Controls, MarkerType, ReactFlow, type Edge, type Node } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import dagre from "@dagrejs/dagre";
import type { GraphPayload } from "@/types";

const NODE_W = 200;
const NODE_H = 72;

function layout(graph: GraphPayload, activeId: string | null) {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: "LR", nodesep: 24, ranksep: 50 });
  g.setDefaultEdgeLabel(() => ({}));
  graph.nodes.forEach((n) => g.setNode(n.node_id, { width: NODE_W, height: NODE_H }));
  graph.edges.forEach((e) => g.setEdge(e.source, e.target));
  dagre.layout(g);

  const nodes: Node[] = graph.nodes.map((n) => {
    const p = g.node(n.node_id);
    const active = n.node_id === activeId;
    return {
      id: n.node_id,
      position: { x: p.x - NODE_W / 2, y: p.y - NODE_H / 2 },
      sourcePosition: "right" as never,
      targetPosition: "left" as never,
      data: {
        label: (
          <div style={{ textAlign: "left", lineHeight: 1.2 }}>
            <div style={{ fontSize: 10, opacity: 0.7, fontFamily: "monospace" }}>{n.node_id}</div>
            <div style={{ fontSize: 12, fontWeight: 600 }}>{n.title}</div>
            <div style={{ fontSize: 10, color: "#a5b4fc" }}>{n.component_type}</div>
          </div>
        ),
      },
      style: {
        width: NODE_W, height: NODE_H, padding: 6, borderRadius: 10, color: "#e2e8f0",
        background: active ? "#78350f" : "#1e293b",
        border: `2px solid ${active ? "#f59e0b" : "#475569"}`,
        boxShadow: active ? "0 0 14px #f59e0b" : "none",
      },
    };
  });
  const edges: Edge[] = graph.edges.map((e) => ({
    id: `${e.source}->${e.target}`,
    source: e.source,
    target: e.target,
    label: e.relation === "NEXT_STEP" ? undefined : e.relation,
    markerEnd: { type: MarkerType.ArrowClosed, color: "#94a3b8" },
    style: { stroke: "#94a3b8" },
    labelStyle: { fontSize: 9, fill: "#94a3b8" },
    animated: nodes.length > 0 && (e.target === activeId),
  }));
  return { nodes, edges };
}

export default function GraphPanel({ graph, activeId }: { graph: GraphPayload | null; activeId: string | null }) {
  const { nodes, edges } = useMemo(() => (graph ? layout(graph, activeId) : { nodes: [], edges: [] }), [graph, activeId]);
  if (!graph) return <div className="h-full flex items-center justify-center text-slate-500">The pedagogical graph appears here.</div>;
  return (
    <ReactFlow style={{ background: "#0b1020" }} nodes={nodes} edges={edges} fitView nodesConnectable={false} proOptions={{ hideAttribution: true }}>
      <Background color="#334155" />
      <Controls showInteractive={false} />
    </ReactFlow>
  );
}
