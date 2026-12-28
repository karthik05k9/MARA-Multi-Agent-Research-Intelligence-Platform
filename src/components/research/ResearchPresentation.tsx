import React from "react";
import { motion } from "motion/react";
import { Brain, Clock3, ExternalLink, FileText, GitBranch, Loader2, Newspaper } from "lucide-react";
import type { NormalizedSource } from "../../types/researchResult";

export const RESEARCH_STEPS = [
  "Planning focused searches",
  "Retrieving cross-source evidence",
  "Normalizing and ranking results",
  "Building the evidence graph",
  "Synthesizing and checking findings",
];

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function typeLabel(type: NormalizedSource["type"]) {
  switch (type) {
    case "paper":
      return "Paper";
    case "article":
      return "Article";
    case "news":
      return "News";
    case "repo":
      return "GitHub Repo";
    case "model":
      return "Model";
    default:
      return type;
  }
}

function typeIcon(type: NormalizedSource["type"]) {
  switch (type) {
    case "paper":
      return <FileText className="h-4 w-4" />;
    case "article":
    case "news":
      return <Newspaper className="h-4 w-4" />;
    case "repo":
      return <GitBranch className="h-4 w-4" />;
    case "model":
      return <Brain className="h-4 w-4" />;
    default:
      return <FileText className="h-4 w-4" />;
  }
}

function sourceAccent(type: NormalizedSource["type"]) {
  switch (type) {
    case "paper":
      return "from-blue-50 to-blue-100 text-blue-700 border-blue-200";
    case "article":
      return "from-amber-50 to-amber-100 text-amber-700 border-amber-200";
    case "news":
      return "from-emerald-50 to-emerald-100 text-emerald-700 border-emerald-200";
    case "repo":
      return "from-violet-50 to-violet-100 text-violet-700 border-violet-200";
    case "model":
      return "from-cyan-50 to-cyan-100 text-cyan-700 border-cyan-200";
    default:
      return "from-slate-50 to-slate-100 text-slate-700 border-slate-200";
  }
}

export function SourceCard({ source }: { source: NormalizedSource }) {
  const accent = sourceAccent(source.type);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-slate-300 hover:shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className={`rounded-xl border bg-gradient-to-br p-2 ${accent}`}>
            {typeIcon(source.type)}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                {typeLabel(source.type)}
              </span>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] text-slate-500">
                {source.source}
              </span>
            </div>
            <a
              href={source.url}
              target="_blank"
              rel="noreferrer"
              className="mt-1 block text-sm font-semibold leading-snug text-slate-900 hover:text-blue-700"
            >
              {source.title}
            </a>
          </div>
        </div>

        <a
          href={source.url}
          target="_blank"
          rel="noreferrer"
          className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-500 transition hover:border-slate-300 hover:text-slate-900"
          aria-label={`Open ${source.title}`}
        >
          <ExternalLink className="h-4 w-4" />
        </a>
      </div>

      <p className="mt-3 text-sm leading-relaxed text-slate-600">
        {source.snippet || "No snippet available."}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {formatDate(source.publishedAt) ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] uppercase tracking-[0.18em] text-slate-500">
            <Clock3 className="h-3.5 w-3.5" />
            {formatDate(source.publishedAt)}
          </span>
        ) : null}
        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] uppercase tracking-[0.18em] text-slate-500">
          Relevance {Math.round(source.relevance * 100)}%
        </span>
        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] uppercase tracking-[0.18em] text-slate-500">
          Freshness {Math.round(source.freshness * 100)}%
        </span>
      </div>

      {source.tags?.length ? (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {source.tags.slice(0, 6).map((tag) => (
            <span
              key={tag}
              className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] text-slate-500"
            >
              {tag}
            </span>
          ))}
        </div>
      ) : null}
    </motion.div>
  );
}

export function CitationText({
  text,
  sources,
}: {
  text: string;
  sources: NormalizedSource[];
}) {
  return (
    <>
      {text.split(/(\[\d+\])/g).map((part, index) => {
        const match = part.match(/^\[(\d+)\]$/);
        if (!match) return <React.Fragment key={index}>{part}</React.Fragment>;
        const source = sources[Number(match[1]) - 1];
        if (!source) return <React.Fragment key={index}>{part}</React.Fragment>;
        return (
          <a
            key={index}
            href={source.url}
            target="_blank"
            rel="noreferrer"
            title={source.title}
            className="mx-0.5 rounded bg-blue-100 px-1 font-semibold text-blue-700 hover:bg-blue-200"
          >
            {part}
          </a>
        );
      })}
    </>
  );
}

export function ResearchProgress({
  activeStep,
  message,
}: {
  activeStep: number;
  message?: string;
}) {
  return (
    <div
      className="mt-5 w-full rounded-2xl border border-blue-100 bg-white p-4"
      role="status"
      aria-live="polite"
    >
      <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-blue-700">
        <Loader2 className="h-4 w-4 animate-spin" />
        Research agents are working
      </div>
      {message ? <p className="mb-3 text-sm text-slate-600">{message}</p> : null}
      <div className="grid gap-2 md:grid-cols-5">
        {RESEARCH_STEPS.map((step, index) => {
          const complete = index < activeStep;
          const active = index === activeStep;
          return (
            <div
              key={step}
              className={`rounded-xl border px-3 py-3 text-xs transition ${
                complete
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : active
                    ? "border-blue-300 bg-blue-50 font-semibold text-blue-800"
                    : "border-slate-200 bg-slate-50 text-slate-400"
              }`}
            >
              <div className="mb-1 text-[10px] font-bold uppercase tracking-wider">
                {complete ? "Complete" : active ? "In progress" : `Step ${index + 1}`}
              </div>
              {step}
            </div>
          );
        })}
      </div>
    </div>
  );
}

