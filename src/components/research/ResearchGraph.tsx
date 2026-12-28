import { useEffect, useMemo, useRef, useState } from "react";
import ForceGraph2D from "react-force-graph-2d";
import { Network, Search } from "lucide-react";
import type { NormalizedSource, TopicNode } from "../../types/researchResult";

export function ResearchGraph({
  query,
  nodes,
  sources,
  selectedNodeId,
  onSelectNode,
}: {
  query: string;
  nodes: TopicNode[];
  sources: NormalizedSource[];
  selectedNodeId: string | null;
  onSelectNode: (id: string | null) => void;
}) {
  const [keywordFilter, setKeywordFilter] = useState("");
  const [graphWidth, setGraphWidth] = useState(900);
  const containerRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<any>(null);

  const shown = useMemo(() => {
    const clean = keywordFilter.trim().toLowerCase();
    const filtered = clean
      ? nodes.filter((node) => node.label.toLowerCase().includes(clean))
      : nodes;
    return filtered.slice(0, 14);
  }, [nodes, keywordFilter]);

  const graphData = useMemo(() => {
    const shownSourceIds = new Set(shown.flatMap((node) => node.sourceIds));
    const graphSources = sources.filter((source) => shownSourceIds.has(source.id)).slice(0, 14);
    const includedSourceIds = new Set(graphSources.map((source) => source.id));
    const graphNodes = [
      {
        id: "query-root",
        label: query,
        kind: "query",
        sourceCount: nodes.length,
        val: 18,
        color: "#2563eb",
        fx: 0,
        fy: 0,
      },
      ...shown.map((node, index) => ({
        id: node.id,
        label: node.label,
        kind: "concept",
        sourceCount: node.sourceCount,
        val: Math.max(5, Math.min(13, 5 + node.sourceCount * 0.8)),
        color: ["#0ea5e9", "#8b5cf6", "#14b8a6", "#f59e0b", "#ec4899"][index % 5],
      })),
      ...graphSources.map((source) => ({
        id: `source:${source.id}`,
        sourceId: source.id,
        label: source.title,
        kind: "source",
        sourceCount: 0,
        val: 3,
        color: "#64748b",
      })),
    ];
    const conceptLinks = shown.map((node) => ({
      source: "query-root",
      target: node.id,
      nodeId: node.id,
      sourceCount: node.sourceCount,
      kind: "concept",
    }));
    const evidenceLinks = shown.flatMap((node) =>
      node.sourceIds
        .filter((sourceId) => includedSourceIds.has(sourceId))
        .map((sourceId) => ({
          source: node.id,
          target: `source:${sourceId}`,
          nodeId: node.id,
          sourceCount: 1,
          kind: "evidence",
        }))
    );
    return { nodes: graphNodes, links: [...conceptLinks, ...evidenceLinks] };
  }, [nodes.length, query, shown, sources]);

  useEffect(() => {
    if (!containerRef.current) return;
    const updateWidth = () => {
      if (containerRef.current) setGraphWidth(Math.max(320, containerRef.current.clientWidth));
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    graph.d3Force("charge")?.strength(-260);
    graph.d3Force("link")?.distance(125).strength(0.75);
    graph.d3ReheatSimulation();
    const timer = window.setTimeout(() => graph.zoomToFit?.(450, 70), 850);
    return () => window.clearTimeout(timer);
  }, [graphData]);

  const selectGraphNode = (node: any) => {
    if (node.id === "query-root") {
      onSelectNode(null);
      return;
    }
    if (node.kind === "source") {
      const concept = shown.find((item) => item.sourceIds.includes(String(node.sourceId)));
      onSelectNode(concept?.id ?? null);
    } else {
      onSelectNode(String(node.id));
    }
    graphRef.current?.centerAt?.(node.x, node.y, 500);
    graphRef.current?.zoom?.(2.2, 500);
  };

  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.08)]">
      <div className="flex flex-col gap-3 border-b border-slate-200 bg-white px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-slate-700">
            <Network className="h-4 w-4 text-blue-600" />
            <span className="text-xs font-semibold uppercase tracking-[0.2em]">
              Key concepts found in the research
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Drag, zoom, or select a concept or relationship to inspect its supporting sources.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-500">
            <Search className="h-3.5 w-3.5" />
            <input
              value={keywordFilter}
              onChange={(event) => setKeywordFilter(event.target.value)}
              placeholder="Find a concept"
              className="w-32 bg-transparent text-xs text-slate-800 outline-none placeholder:text-slate-400"
            />
          </label>
          <button
            onClick={() => onSelectNode(null)}
            className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              selectedNodeId === null
                ? "border-blue-300 bg-blue-50 text-blue-700"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            All evidence
          </button>
          <button
            onClick={() => graphRef.current?.zoomToFit?.(500, 70)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Recenter
          </button>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
            {nodes.length} concepts
          </div>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto border-b border-slate-200 bg-slate-50 px-5 py-3" aria-label="Research concepts">
        {shown.map((node) => (
          <button
            key={node.id}
            onClick={() => onSelectNode(node.id)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
              selectedNodeId === node.id
                ? "border-blue-300 bg-blue-600 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:text-blue-700"
            }`}
          >
            {node.label} · {node.sourceCount}
          </button>
        ))}
      </div>

      <div ref={containerRef} className="relative h-[520px] bg-white">
        <ForceGraph2D
          ref={graphRef}
          width={graphWidth}
          height={520}
          graphData={graphData}
          backgroundColor="#ffffff"
          enableNodeDrag
          enablePanInteraction
          enableZoomInteraction
          minZoom={0.6}
          maxZoom={5}
          warmupTicks={40}
          cooldownTicks={140}
          d3AlphaDecay={0.035}
          d3VelocityDecay={0.28}
          linkColor={(link: any) => link.nodeId === selectedNodeId ? "#2563eb" : "#cbd5e1"}
          linkWidth={(link: any) => link.nodeId === selectedNodeId ? 3 : 1.5}
          linkDirectionalParticles={(link: any) => link.nodeId === selectedNodeId ? 3 : 0}
          linkDirectionalParticleColor={() => "#2563eb"}
          linkDirectionalParticleWidth={2.5}
          onNodeClick={selectGraphNode}
          onLinkClick={(link: any) => onSelectNode(String(link.nodeId))}
          nodePointerAreaPaint={(node: any, color, context) => {
            context.fillStyle = color;
            context.beginPath();
            const pointerRadius = node.kind === "query" ? 21 : node.kind === "source" ? 10 : 16;
            context.arc(node.x, node.y, pointerRadius, 0, 2 * Math.PI);
            context.fill();
          }}
          nodeCanvasObject={(node: any, context, globalScale) => {
            const active = node.id === selectedNodeId;
            const radius = node.kind === "query"
              ? 15
              : node.kind === "source"
                ? 5
                : Math.max(7, Math.min(12, 6 + node.sourceCount * 0.55));
            context.beginPath();
            context.arc(node.x, node.y, radius + (active ? 3 : 0), 0, 2 * Math.PI);
            context.fillStyle = active ? "#1d4ed8" : node.color;
            context.fill();
            context.lineWidth = active ? 3 : 1.5;
            context.strokeStyle = active ? "#93c5fd" : "#ffffff";
            context.stroke();

            const fontSize = Math.max(
              10 / globalScale,
              node.kind === "query" ? 5.2 : node.kind === "source" ? 3.4 : 4.4
            );
            context.font = `${node.kind === "query" ? 700 : 600} ${fontSize}px Inter, sans-serif`;
            context.textAlign = "center";
            context.textBaseline = "top";
            const label = String(node.label);
            const maxLabel = node.kind === "query" ? 34 : node.kind === "source" ? 20 : 24;
            const display = label.length > maxLabel ? `${label.slice(0, maxLabel - 3)}...` : label;
            const textWidth = context.measureText(display).width;
            context.fillStyle = "rgba(255,255,255,.94)";
            context.fillRect(node.x - textWidth / 2 - 3, node.y + radius + 3, textWidth + 6, fontSize + 5);
            context.fillStyle = node.kind === "query" ? "#1e3a8a" : node.kind === "source" ? "#475569" : "#334155";
            context.fillText(display, node.x, node.y + radius + 5);
          }}
        />
        {!shown.length ? (
          <div className="pointer-events-none absolute inset-0 flex items-end justify-center pb-8 text-sm text-slate-500">
            No concepts match that filter.
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-200 bg-slate-50 px-5 py-3 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Research question
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-violet-500" /> Evidence-backed concept
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-slate-500" /> Retrieved source
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-px w-5 bg-slate-400" /> Connection to supporting sources
        </span>
        <span className="ml-auto">Circle size reflects the amount of supporting evidence</span>
      </div>
    </div>
  );
}

