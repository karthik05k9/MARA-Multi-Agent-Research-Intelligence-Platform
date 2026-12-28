import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  Brain,
  ChevronDown,
  ChevronRight,
  Clock3,
  Filter,
  Layers,
  Loader2,
  MessageSquareText,
  Plus,
  Search,
  Sparkles,
  SquareStack,
  WandSparkles,
  Info,
  RotateCcw,
  CheckCircle2,
  ShieldCheck,
  AlertTriangle,
  Radio,
  PlayCircle,
  Database,
  Download,
  Trash2,
  CircleStop,
} from "lucide-react";
import type {
  NormalizedSource,
  ResearchResult,
  ResearchStreamEvent,
} from "../types/researchResult";
import { DEMO_FOLLOW_UPS, DEMO_QUERY, DEMO_RESULT } from "../data/demoResearch";
import { readResearchEventStream } from "../researchStream";
import { ResearchGraph } from "../components/research/ResearchGraph";
import {
  CitationText,
  RESEARCH_STEPS,
  ResearchProgress,
  SourceCard,
} from "../components/research/ResearchPresentation";

type SummaryMode = "brief" | "extensive";
type SourceTab = "all" | "paper" | "news" | "repo" | "model";
type SourceSort = "ranked" | "newest";

interface RecentSearchItem {
  id: string;
  query: string;
  timestamp: string;
  result: ResearchResult;
  demo?: boolean;
}

interface FollowUpMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citationIds?: string[];
}

const RECENTS_KEY = "mara_recents_v1";
function formatTime(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDate(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function groupByType(sources: NormalizedSource[]) {
  return sources.reduce<Record<string, NormalizedSource[]>>((acc, src) => {
    acc[src.type] ??= [];
    acc[src.type].push(src);
    return acc;
  }, {});
}

async function responseError(response: Response, fallback: string) {
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const payload = await response.json().catch(() => null) as { error?: unknown } | null;
    const message = String(payload?.error ?? "").trim();
    if (message) return message;
  }
  const text = await response.text().catch(() => "");
  return text.trim() || fallback;
}

export default function ResearchExplorer() {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<ResearchResult | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [summaryMode, setSummaryMode] = useState<SummaryMode>("extensive");
  const [sourceTab, setSourceTab] = useState<SourceTab>("all");
  const [sourceSort, setSourceSort] = useState<SourceSort>("ranked");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recents, setRecents] = useState<RecentSearchItem[]>([]);
  const [sidebarFilter, setSidebarFilter] = useState("");
  const [bottomQuery, setBottomQuery] = useState("");
  const [followUps, setFollowUps] = useState<FollowUpMessage[]>([]);
  const [followUpLoading, setFollowUpLoading] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [maxResults, setMaxResults] = useState(10);
  const [progressMessage, setProgressMessage] = useState(RESEARCH_STEPS[0]);
  const searchAbortRef = useRef<AbortController | null>(null);
  const demoRunRef = useRef(0);

  useEffect(() => () => searchAbortRef.current?.abort(), []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(RECENTS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as RecentSearchItem[];
      setRecents(Array.isArray(parsed) ? parsed : []);
    } catch {
      setRecents([]);
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(RECENTS_KEY, JSON.stringify(recents.slice(0, 10)));
    } catch {
      // ignore storage errors
    }
  }, [recents]);

  const selectedNode = useMemo(() => {
    if (!result || !selectedNodeId) return null;
    return result.nodes.find((n) => n.id === selectedNodeId) ?? null;
  }, [result, selectedNodeId]);

  const scopedSources = useMemo(() => {
    if (!result) return [] as NormalizedSource[];

    let list = result.sources;
    if (selectedNode) {
      list = list.filter((s) => selectedNode.sourceIds.includes(s.id));
    }
    return list;
  }, [result, selectedNode]);

  const visibleSources = useMemo(() => {
    let list = scopedSources;
    if (sourceTab !== "all") {
      list = list.filter((source) =>
        sourceTab === "news"
          ? source.type === "news" || source.type === "article"
          : source.type === sourceTab
      );
    }
    return [...list].sort((a, b) => {
      if (sourceSort === "newest") {
        const timeA = new Date(a.publishedAt).getTime();
        const timeB = new Date(b.publishedAt).getTime();
        return (Number.isNaN(timeB) ? 0 : timeB) - (Number.isNaN(timeA) ? 0 : timeA);
      }
      const scoreA = a.relevance * 0.7 + a.freshness * 0.3;
      const scoreB = b.relevance * 0.7 + b.freshness * 0.3;
      return scoreB - scoreA;
    });
  }, [scopedSources, sourceTab, sourceSort]);

  const groupedSources = useMemo(() => groupByType(scopedSources), [scopedSources]);
  const visibleGroupedSources = useMemo(() => groupByType(visibleSources), [visibleSources]);

  const visibleRecents = useMemo(() => {
    const q = sidebarFilter.trim().toLowerCase();
    if (!q) return recents;
    return recents.filter((r) => r.query.toLowerCase().includes(q));
  }, [recents, sidebarFilter]);

  const summaryText = useMemo(() => {
    if (!result) return "";
    return summaryMode === "brief" ? result.summary.brief : result.summary.extensive;
  }, [result, summaryMode]);

  const addRecent = (next: ResearchResult, demo = false) => {
    setRecents((prev) => {
      const filtered = prev.filter((r) => r.query.toLowerCase() !== next.query.toLowerCase());
      return [
        {
          id: `${Date.now()}`,
          query: next.query,
          timestamp: next.generatedAt,
          result: next,
          demo,
        },
        ...filtered,
      ].slice(0, 10);
    });
  };

  const queryBackend = async (input: string) => {
    const clean = input.trim();
    if (!clean) {
      setError("Please enter a query.");
      return;
    }

    setLoading(true);
    setIsDemo(false);
    setLoadingStep(0);
    setProgressMessage(RESEARCH_STEPS[0]);
    setError(null);
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    try {
      const res = await fetch("/api/research/query/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          query: clean,
          maxResults,
        }),
      });

      const contentType = res.headers.get("content-type") || "";
      if (!res.ok) {
        throw new Error(await responseError(res, "Research request failed."));
      }
      if (!contentType.includes("text/event-stream")) {
        const text = await res.text();
        throw new Error(`Expected a research event stream, got ${contentType}. ${text.slice(0, 120)}`);
      }

      let data: ResearchResult | null = null;
      await readResearchEventStream(res, (event: ResearchStreamEvent) => {
        if (event.type === "progress") {
          setLoadingStep(event.progress.step);
          setProgressMessage(event.progress.message);
        } else if (event.type === "result") {
          data = event.result;
        } else {
          throw new Error(event.error);
        }
      });
      if (!data) throw new Error("The research stream ended before returning a result.");

      setResult(data);
      setSelectedNodeId(null);
      setSummaryMode("extensive");
      setSourceTab("all");
      setSourceSort("ranked");
      setQuery("");
      setBottomQuery("");
      setFollowUps([]);
      addRecent(data);
    } catch (error) {
      const aborted = error instanceof Error && error.name === "AbortError";
      setError(aborted ? "Research cancelled." : error instanceof Error ? error.message : "Failed to search.");
    } finally {
      if (searchAbortRef.current === controller) searchAbortRef.current = null;
      setLoading(false);
    }
  };

  const loadDemoResearch = async () => {
    if (loading) return;
    setLoading(true);
    setError(null);
    setIsDemo(true);
    setFollowUps([]);
    setSelectedNodeId(null);
    setSourceTab("all");
    setSourceSort("ranked");
    setSummaryMode("extensive");
    const runId = ++demoRunRef.current;

    for (let index = 0; index < RESEARCH_STEPS.length; index += 1) {
      setLoadingStep(index);
      setProgressMessage(RESEARCH_STEPS[index]);
      await new Promise((resolve) => window.setTimeout(resolve, 420));
      if (demoRunRef.current !== runId) return;
    }

    setResult(DEMO_RESULT);
    setQuery("");
    setBottomQuery("");
    addRecent(DEMO_RESULT, true);
    setLoading(false);
  };

  const cancelResearch = () => {
    demoRunRef.current += 1;
    searchAbortRef.current?.abort();
    searchAbortRef.current = null;
    setLoading(false);
    setError("Research cancelled.");
  };

  const openRecent = (item: RecentSearchItem) => {
    setResult(item.result);
    setSelectedNodeId(null);
    setSummaryMode("extensive");
    setSourceTab("all");
    setSourceSort("ranked");
    setQuery(item.query);
    setBottomQuery("");
    setFollowUps([]);
    setError(null);
    setIsDemo(Boolean(item.demo));
  };

  const startNewChat = () => {
    setResult(null);
    setSelectedNodeId(null);
    setSummaryMode("extensive");
    setSourceTab("all");
    setSourceSort("ranked");
    setQuery("");
    setBottomQuery("");
    setFollowUps([]);
    setError(null);
    setIsDemo(false);
  };

  const exportResearch = () => {
    if (!result) return;
    const markdown = [
      `# ${result.query}`,
      "",
      `Generated: ${result.generatedAt}`,
      "",
      "## Research synthesis",
      "",
      result.summary.extensive,
      "",
      "## Evidence-backed findings",
      "",
      ...result.intelligence.insights.flatMap((insight) => [
        `### ${insight.title}`,
        "",
        insight.explanation,
        "",
      ]),
      "## Consensus",
      "",
      ...result.intelligence.consensus.map((item) => `- ${item}`),
      "",
      "## Evidence gaps",
      "",
      ...result.intelligence.gaps.map((item) => `- ${item}`),
      "",
      "## Sources",
      "",
      ...result.sources.map(
        (source, index) =>
          `[${index + 1}] [${source.title}](${source.url}) — ${source.source}`
      ),
      "",
    ].join("\n");
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${result.query.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "mara-research"}.md`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const onMainSearch = () => queryBackend(query);
  const onBottomSearch = async (suggestedQuestion?: string) => {
    const question = (suggestedQuestion ?? bottomQuery).trim();
    if (!question || !result || followUpLoading) return;

    const evidenceSources = selectedNode
      ? result.sources.filter((source) => selectedNode.sourceIds.includes(source.id))
      : result.sources;
    const userMessage: FollowUpMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: question,
    };

    setFollowUps((previous) => [...previous, userMessage]);
    setBottomQuery("");
    setFollowUpLoading(true);
    setError(null);

    if (isDemo) {
      const savedAnswer = question.toLowerCase().includes("coordination")
        ? DEMO_FOLLOW_UPS[1]
        : DEMO_FOLLOW_UPS[0];
      await new Promise((resolve) => window.setTimeout(resolve, 650));
      setFollowUps((previous) => [
        ...previous,
        {
          id: `assistant-demo-${Date.now()}`,
          role: "assistant",
          content: savedAnswer.answer,
          citationIds: [...savedAnswer.citationIds],
        },
      ]);
      setFollowUpLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/research/follow-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          originalQuery: result.query,
          sources: evidenceSources.map(({ raw: _raw, ...source }) => source),
          history: followUps.map(({ role, content }) => ({ role, content })),
        }),
      });

      if (!res.ok) {
        throw new Error(await responseError(res, "Could not answer from the retrieved documents."));
      }

      const answer = await res.json() as { answer: string; citationIds: string[] };
      setFollowUps((previous) => [
        ...previous,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: answer.answer,
          citationIds: answer.citationIds,
        },
      ]);
    } catch (err: any) {
      setFollowUps((previous) => [
        ...previous,
        {
          id: `assistant-error-${Date.now()}`,
          role: "assistant",
          content: err?.message || "Could not answer from the retrieved documents.",
          citationIds: [],
        },
      ]);
    } finally {
      setFollowUpLoading(false);
    }
  };

  const hasResult = Boolean(result);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto flex min-h-screen max-w-[1800px]">
        {/* Sidebar */}
        <aside className="hidden w-[290px] flex-col border-r border-slate-200 bg-white px-4 py-4 shadow-[2px_0_18px_rgba(15,23,42,0.03)] lg:flex">
          <div className="flex items-center justify-between gap-3 px-1">
            <div>
              <div className="text-2xl font-extrabold tracking-tight text-blue-700">MARA</div>
              <div className="text-sm text-slate-500">Multi Agentic Research Assistant</div>
            </div>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
              v1
            </span>
          </div>

          <button
            onClick={startNewChat}
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-700 transition hover:bg-blue-100"
          >
            <Plus className="h-4 w-4" />
            New Chat
          </button>

          <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="flex items-center gap-2 text-slate-500">
              <Search className="h-4 w-4" />
              <input
                value={sidebarFilter}
                onChange={(e) => setSidebarFilter(e.target.value)}
                placeholder="Search chats"
                aria-label="Search recent research"
                className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
              />
            </div>
          </div>

          <div className="mt-6 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              <Clock3 className="h-4 w-4" />
              Recents
            </div>
            {recents.length ? (
              <button
                onClick={() => setRecents([])}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                aria-label="Clear recent research"
                title="Clear recent research"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <div className="mt-3 flex-1 overflow-y-auto pr-1">
            {visibleRecents.length ? (
              <div className="space-y-2">
                {visibleRecents.map((item) => {
                  const active = result?.query === item.result.query;
                  return (
                    <button
                      key={item.id}
                      onClick={() => openRecent(item)}
                      className={`w-full rounded-2xl border px-3 py-3 text-left transition ${
                        active
                          ? "border-blue-200 bg-blue-50"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-slate-900">
                            {item.query}
                          </div>
                          <div className="mt-1 text-xs text-slate-500">
                            {formatTime(item.timestamp) || formatDate(item.timestamp)}
                            {item.demo ? " · Demo snapshot" : ""}
                          </div>
                        </div>
                        <RotateCcw className="h-4 w-4 shrink-0 text-slate-400" />
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">
                No recents yet. Run your first search.
              </div>
            )}
          </div>

          <div className="mt-4 border-t border-slate-200 pt-4 text-xs text-slate-400">
            Powered by multi-agent retrieval
          </div>
        </aside>

        {/* Main panel */}
        <main className="flex min-w-0 flex-1 flex-col px-5 py-5 lg:px-6 lg:py-6">
          <div className="mb-4 flex items-center justify-between lg:hidden">
            <div>
              <div className="text-xl font-extrabold tracking-tight text-blue-700">MARA</div>
              <div className="text-xs text-slate-500">Research Intelligence Platform</div>
            </div>
            {hasResult ? (
              <button
                onClick={startNewChat}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
              >
                New research
              </button>
            ) : null}
          </div>
          {!hasResult ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-[28px] border border-slate-200 bg-white px-8 py-10 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-3xl bg-blue-50 text-blue-700">
                <WandSparkles className="h-8 w-8" />
              </div>
              <div className="text-center">
                <div className="text-5xl font-black tracking-tight text-blue-700 md:text-6xl">MARA</div>
                <div className="mt-2 text-xl font-semibold text-slate-900 md:text-2xl">
                  Multi Agentic Research Assistant
                </div>
                <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 md:text-base">
                  Search papers, news, repositories, and models. Select a key concept to inspect its evidence, then ask follow-up questions using only the retrieved documents.
                </p>
              </div>

              <div className="mt-10 w-full max-w-3xl rounded-[28px] border border-slate-200 bg-slate-50 p-3 shadow-sm">
                <div className="flex flex-col gap-3 md:flex-row md:items-center">
                  <div className="flex-1 rounded-2xl border border-slate-200 bg-white px-4 py-3">
                    <div className="flex items-center gap-2 text-slate-500">
                      <Search className="h-4 w-4" />
                      <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") onMainSearch();
                        }}
                        placeholder="Ask about Applied NLP, agentic systems, RAG, fine-tuning..."
                        aria-label="Research question"
                        className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400 md:text-base"
                      />
                    </div>
                  </div>
                  <button
                    onClick={loading ? cancelResearch : onMainSearch}
                    className={`inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-semibold text-white transition ${
                      loading ? "bg-rose-600 hover:bg-rose-500" : "bg-blue-600 hover:bg-blue-500"
                    }`}
                  >
                    {loading ? <CircleStop className="h-4 w-4" /> : <Search className="h-4 w-4" />}
                    {loading ? "Cancel" : "Search"}
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-1">
                  <span className="text-xs text-slate-500">
                    Searches scholarly work, news, repositories, and models in parallel.
                  </span>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
                    Results per source
                    <select
                      value={maxResults}
                      onChange={(event) => setMaxResults(Number(event.target.value))}
                      disabled={loading}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs outline-none"
                    >
                      <option value={5}>5</option>
                      <option value={10}>10</option>
                      <option value={15}>15</option>
                      <option value={25}>25</option>
                    </select>
                  </label>
                </div>
                {error ? <div className="mt-3 text-sm text-rose-600">{error}</div> : null}
                {loading ? <ResearchProgress activeStep={loadingStep} message={progressMessage} /> : null}
              </div>

              <button
                onClick={loadDemoResearch}
                disabled={loading}
                className="mt-5 flex w-full max-w-3xl items-center justify-between gap-4 rounded-2xl border border-violet-200 bg-violet-50 px-5 py-4 text-left transition hover:border-violet-300 hover:bg-violet-100 disabled:opacity-60"
              >
                <span className="flex items-center gap-3">
                  <span className="rounded-xl bg-white p-2 text-violet-700 shadow-sm">
                    <PlayCircle className="h-5 w-5" />
                  </span>
                  <span>
                    <span className="block text-sm font-bold text-violet-950">Explore the saved demonstration</span>
                    <span className="mt-0.5 block text-xs text-violet-700">{DEMO_QUERY}</span>
                  </span>
                </span>
                <span className="hidden rounded-full border border-violet-200 bg-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-violet-700 md:block">
                  No API required
                </span>
              </button>

              <div className="mt-6 grid w-full max-w-4xl grid-cols-1 gap-3 md:grid-cols-3">
                {[
                  "What is happening in Applied NLP?",
                  "Search recent agentic workflow papers",
                  "Find GitHub repos for RAG systems",
                ].map((suggestion) => (
                  <button
                    key={suggestion}
                    disabled={loading}
                    onClick={() => {
                      setQuery(suggestion);
                      queryBackend(suggestion);
                    }}
                    className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left text-sm text-slate-700 transition hover:border-blue-200 hover:bg-blue-50"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col gap-4">
              {/* Top header */}
              <div className="rounded-[28px] border border-slate-200 bg-white px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="text-2xl font-bold tracking-tight text-slate-900">
                        {result?.query}
                      </div>
                      {isDemo ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-violet-700">
                          <Database className="h-3.5 w-3.5" />
                          Saved demo snapshot
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-slate-500">
                      <span>{result?.sources.length ?? 0} sources found</span>
                      <span>•</span>
                      <span>{isDemo ? "Snapshot" : "Generated"} on {result ? formatDate(result.generatedAt) : ""} {result ? formatTime(result.generatedAt) : ""}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={exportResearch}
                      className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      <Download className="h-4 w-4" />
                      Export Markdown
                    </button>
                    <button
                      onClick={startNewChat}
                      className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      <RotateCcw className="h-4 w-4" />
                      New Search
                    </button>
                  </div>
                </div>
              </div>

              {/* Node graph */}
              {result ? (
                <ResearchGraph
                  query={result.query}
                  nodes={result.nodes}
                  sources={result.sources}
                  selectedNodeId={selectedNodeId}
                  onSelectNode={setSelectedNodeId}
                />
              ) : null}

              {/* Summary + Sources */}
              <div className="grid min-h-0 flex-1 grid-cols-1 items-start gap-4 xl:grid-cols-2">
                <section className="min-h-0 rounded-3xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] xl:sticky xl:top-4">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-slate-500">
                      <BarChart3 className="h-4 w-4 text-blue-700" />
                      <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
                        Research findings from retrieved sources
                      </span>
                    </div>
                    <div className="inline-flex rounded-2xl border border-slate-200 bg-slate-50 p-1">
                      <button
                        onClick={() => setSummaryMode("brief")}
                        className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                          summaryMode === "brief"
                            ? "bg-blue-600 text-white"
                            : "text-slate-600 hover:bg-white"
                        }`}
                      >
                        Brief Summary
                      </button>
                      <button
                        onClick={() => setSummaryMode("extensive")}
                        className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                          summaryMode === "extensive"
                            ? "bg-blue-600 text-white"
                            : "text-slate-600 hover:bg-white"
                        }`}
                      >
                        Extensive Summary
                      </button>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <div className="mb-3 flex items-center gap-2 text-slate-500">
                      <Sparkles className="h-4 w-4 text-blue-700" />
                      <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
                        {selectedNode
                          ? `Evidence connected to ${selectedNode.label}`
                          : summaryMode === "brief"
                            ? "Brief research synthesis"
                            : "Detailed research synthesis"}
                      </span>
                    </div>
                    {selectedNode ? (
                      <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50 p-3">
                        <p className="text-sm leading-relaxed text-blue-950">{selectedNode.summaryHint}</p>
                        <div className="mt-3 text-[10px] font-bold uppercase tracking-[0.16em] text-blue-700">
                          Retrieved from these sources
                        </div>
                        <div className="mt-2 space-y-1.5">
                          {result.sources
                            .filter((source) => selectedNode.sourceIds.includes(source.id))
                            .map((source, index) => (
                              <a
                                key={source.id}
                                href={source.url}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-start gap-2 text-xs leading-relaxed text-blue-800 hover:text-blue-600"
                              >
                                <span className="font-bold">[{index + 1}]</span>
                                <span>{source.title} <span className="text-blue-500">— {source.source}</span></span>
                              </a>
                            ))}
                        </div>
                      </div>
                    ) : null}
                    <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                      {summaryText
                        ? <CitationText text={summaryText} sources={result.sources} />
                        : "Run a search to see the summary."}
                    </div>
                  </div>

                  {result.intelligence?.agentRuns?.length ? (
                    <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-950 p-4 text-white">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <Brain className="h-4 w-4 text-cyan-400" />
                            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-300">
                              Agent Intelligence
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            Retrieval agents feed a graph analyst and evidence critic.
                          </p>
                        </div>
                        <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider ${
                          result.intelligence.usedLLM
                            ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                            : "border-amber-400/30 bg-amber-400/10 text-amber-300"
                        }`}>
                          {result.intelligence.usedLLM ? "AI synthesis" : "Fallback synthesis"}
                        </span>
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-2">
                        {result.intelligence.agentRuns.map((agent) => (
                          <div
                            key={agent.id}
                            title={agent.message}
                            className="rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2"
                          >
                            <div className="flex items-center gap-2">
                              {agent.status === "completed" ? (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                              ) : (
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                              )}
                              <span className="truncate text-xs font-semibold text-slate-200">{agent.name}</span>
                            </div>
                            <div className="mt-1 truncate pl-5 text-[10px] text-slate-500">
                              {typeof agent.sourceCount === "number"
                                ? `${agent.sourceCount} outputs`
                                : agent.role}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {result.intelligence?.insights?.length ? (
                    <div className="mt-4">
                      <div className="mb-3 flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-violet-600" />
                        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
                          Evidence-backed findings
                        </span>
                      </div>
                      <div className="space-y-3">
                        {result.intelligence.insights.map((insight, index) => {
                          const connectedNode = result.nodes.find((node) =>
                            insight.sourceIds.some((sourceId) => node.sourceIds.includes(sourceId))
                          );
                          return (
                            <div key={`${insight.title}-${index}`} className="rounded-2xl border border-slate-200 bg-white p-4">
                              <div className="flex items-start gap-3">
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-xs font-black text-violet-700">
                                  {index + 1}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <h4 className="text-sm font-semibold text-slate-900">{insight.title}</h4>
                                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{insight.explanation}</p>
                                  <div className="mt-3 flex flex-wrap items-center gap-2">
                                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                      {insight.sourceIds.length} linked evidence items
                                    </span>
                                    {connectedNode ? (
                                      <button
                                        onClick={() => setSelectedNodeId(connectedNode.id)}
                                        className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-violet-700 hover:bg-violet-100"
                                      >
                                        Highlight evidence
                                      </button>
                                    ) : null}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {(result.intelligence?.consensus?.length || result.intelligence?.gaps?.length) ? (
                    <div className="mt-4 grid gap-3 md:grid-cols-2">
                      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                        <div className="flex items-center gap-2 text-emerald-800">
                          <ShieldCheck className="h-4 w-4" />
                          <span className="text-xs font-bold uppercase tracking-wider">Consensus</span>
                        </div>
                        <ul className="mt-3 space-y-2 text-xs leading-relaxed text-emerald-950/75">
                          {(result.intelligence?.consensus ?? []).map((item) => <li key={item}>• {item}</li>)}
                        </ul>
                      </div>
                      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                        <div className="flex items-center gap-2 text-amber-800">
                          <AlertTriangle className="h-4 w-4" />
                          <span className="text-xs font-bold uppercase tracking-wider">Evidence gaps</span>
                        </div>
                        <ul className="mt-3 space-y-2 text-xs leading-relaxed text-amber-950/75">
                          {(result.intelligence?.gaps ?? []).map((item) => <li key={item}>• {item}</li>)}
                        </ul>
                      </div>
                    </div>
                  ) : null}

                  {selectedNode ? (
                    <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
                      <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                        Selected Concept
                      </div>
                      <div className="mt-2 text-lg font-semibold text-slate-900">
                        {selectedNode.label}
                      </div>
                      <p className="mt-1 text-sm leading-relaxed text-slate-600">
                        {selectedNode.summaryHint}
                      </p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] uppercase tracking-[0.18em] text-slate-500">
                          {selectedNode.sourceCount} sources
                        </span>
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] uppercase tracking-[0.18em] text-slate-500">
                          Score {selectedNode.score}
                        </span>
                      </div>
                    </div>
                  ) : null}
                </section>

                <section className="min-h-0 rounded-3xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                  <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                    <div>
                      <div className="flex items-center gap-2 text-slate-500">
                        <Filter className="h-4 w-4 text-blue-700" />
                        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
                          Information retrieved from sources
                        </span>
                      </div>
                      <div className="mt-1 text-sm text-slate-500">
                        {selectedNode ? (
                          <span className="font-medium text-emerald-700">
                            {selectedNode.label} ({visibleSources.length})
                          </span>
                        ) : (
                          <span>Showing {visibleSources.length} of {scopedSources.length} sources</span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {([
                        ["all", `All (${scopedSources.length})`],
                        ["paper", `Papers (${groupedSources.paper?.length ?? 0})`],
                        ["news", `News/Articles (${(groupedSources.news?.length ?? 0) + (groupedSources.article?.length ?? 0)})`],
                        ["repo", `GitHub Repos (${groupedSources.repo?.length ?? 0})`],
                        ["model", `Models (${groupedSources.model?.length ?? 0})`],
                      ] as const).map(([tab, label]) => (
                        <button
                          key={tab}
                          onClick={() => setSourceTab(tab)}
                          className={`rounded-2xl border px-3 py-2 text-xs font-semibold transition ${
                            sourceTab === tab
                              ? "border-blue-300 bg-blue-50 text-blue-700"
                              : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-white"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                      <label className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600">
                        Sort
                        <select
                          value={sourceSort}
                          onChange={(event) => setSourceSort(event.target.value as SourceSort)}
                          className="bg-transparent text-xs text-slate-800 outline-none"
                          aria-label="Sort retrieved sources"
                        >
                          <option value="ranked">Best match</option>
                          <option value="newest">Newest</option>
                        </select>
                      </label>
                    </div>
                  </div>

                  <div className="max-h-[900px] space-y-4 overflow-y-auto pr-1">
                    {visibleSources.length ? (
                      (Object.entries({
                        paper: visibleGroupedSources.paper ?? [],
                        news: visibleGroupedSources.news ?? [],
                        article: visibleGroupedSources.article ?? [],
                        repo: visibleGroupedSources.repo ?? [],
                        model: visibleGroupedSources.model ?? [],
                      }) as Array<[string, NormalizedSource[]]>).map(([type, items]) => {
                        if (!items.length) return null;
                        return (
                          <div key={type} className="space-y-3">
                            <div className="flex items-center gap-2">
                              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                {type}
                              </span>
                              <span className="text-xs text-slate-500">{items.length} items</span>
                            </div>
                            <div className="grid grid-cols-1 gap-4">
                              {items.map((source) => (
                                <SourceCard key={source.id} source={source} />
                              ))}
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-sm text-slate-500">
                        No retrieved sources match the selected concept or filter.
                      </div>
                    )}
                  </div>
                </section>
              </div>

              {followUps.length || followUpLoading ? (
                <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                  <div className="flex items-center gap-2">
                    <MessageSquareText className="h-4 w-4 text-blue-600" />
                    <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
                      Questions answered from this research
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Answers below use only the documents retrieved for this study.
                  </p>
                  <div className="mt-4 space-y-3">
                    {followUps.map((message) => {
                      const citedSources = (message.citationIds ?? [])
                        .map((id) => result.sources.find((source) => source.id === id))
                        .filter(Boolean) as NormalizedSource[];
                      return (
                        <div
                          key={message.id}
                          className={`rounded-2xl border p-4 ${
                            message.role === "user"
                              ? "ml-auto max-w-[85%] border-blue-200 bg-blue-50"
                              : "mr-auto max-w-[92%] border-slate-200 bg-slate-50"
                          }`}
                        >
                          <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">
                            {message.role === "user" ? "Your question" : "Answer from retrieved documents"}
                          </div>
                          <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                            <CitationText text={message.content} sources={citedSources} />
                          </div>
                          {citedSources.length ? (
                            <div className="mt-3 border-t border-slate-200 pt-3">
                              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">
                                Sources used
                              </div>
                              <div className="mt-2 flex flex-wrap gap-2">
                                {citedSources.map((source, index) => (
                                  <a
                                    key={source.id}
                                    href={source.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-blue-700 hover:border-blue-300"
                                  >
                                    [{index + 1}] {source.title}
                                  </a>
                                ))}
                              </div>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                    {followUpLoading ? (
                      <div className="mr-auto flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500">
                        <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                        Reading the retrieved documents...
                      </div>
                    ) : null}
                  </div>
                </section>
              ) : null}

              {/* Bottom search bar */}
              <div className="rounded-[28px] border border-slate-200 bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                {isDemo ? (
                  <div className="mb-3 flex flex-wrap items-center gap-2 px-1">
                    <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                      Try a saved follow-up
                    </span>
                    {DEMO_FOLLOW_UPS.map((followUp) => (
                      <button
                        key={followUp.question}
                        onClick={() => {
                          setSelectedNodeId(null);
                          void onBottomSearch(followUp.question);
                        }}
                        disabled={followUpLoading}
                        className="rounded-full border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700 transition hover:bg-violet-100 disabled:opacity-60"
                      >
                        {followUp.question}
                      </button>
                    ))}
                  </div>
                ) : null}
                <div className="flex flex-col gap-3 md:flex-row md:items-center">
                  <div className="flex flex-1 items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <MessageSquareText className="h-4 w-4 text-slate-400" />
                    <input
                      value={bottomQuery}
                      onChange={(e) => setBottomQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void onBottomSearch();
                      }}
                      placeholder="Ask a follow-up using only the retrieved documents..."
                      aria-label="Ask a follow-up question"
                      className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400 md:text-base"
                    />
                  </div>
                  <button
                    onClick={() => void onBottomSearch()}
                    disabled={followUpLoading || !bottomQuery.trim()}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-blue-600 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:opacity-60"
                  >
                    {followUpLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                    Ask documents
                  </button>
                </div>
                <div className="mt-2 text-center text-xs text-slate-500">
                  {selectedNode
                    ? `Using only the ${selectedNode.sourceCount} sources connected to ${selectedNode.label}.`
                    : "Using only the sources already retrieved for this research."}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
