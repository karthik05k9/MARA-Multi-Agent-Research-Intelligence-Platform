import type {
  AgentRun,
  NormalizedSource,
  ResearchProgress,
  ResearchResult,
} from "../../shared/research";
import { fetchArxivPapers } from "../agents/arxivAgent";
import { fetchGithubRepos } from "../agents/githubAgent";
import { fetchHuggingFaceModels } from "../agents/huggingfaceAgent";
import { fetchIeeePapers } from "../agents/ieeeAgent";
import { synthesizeResearch } from "../agents/intelligenceAgent";
import { fetchTechNews } from "../agents/newsAgent";
import { fetchOpenAlexPapers } from "../agents/openAlexAgent";
import { understandQuery } from "../agents/queryAgent";
import { buildTopicNodes } from "../agents/topicNodeAgent";
import { createLLMClient } from "../llm/provider";
import { dedupeAndSortSources } from "../utils/normalize";

interface RunResearchOptions {
  query: string;
  maxResults: number;
  onProgress?: (progress: ResearchProgress) => void;
  signal?: AbortSignal;
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function publicSource(source: NormalizedSource): NormalizedSource {
  const { raw: _raw, ...cleanSource } = source;
  return cleanSource;
}

export async function runResearch({
  query,
  maxResults,
  onProgress = () => undefined,
  signal,
}: RunResearchOptions): Promise<ResearchResult> {
  signal?.throwIfAborted();
  onProgress({
    step: 0,
    stage: "planning",
    message: "Interpreting the question and preparing focused searches.",
  });

  let researchQueries = [query];
  let queryPlanningUsedLLM = false;
  try {
    const plan = await understandQuery(createLLMClient(), query, "all", "research", signal);
    const candidates = [
      plan.topic,
      ...plan.searchTerms.slice(0, 3).map((term) =>
        plan.topic.toLowerCase().includes(term.toLowerCase()) ? plan.topic : `${plan.topic} ${term}`
      ),
    ];
    researchQueries = [...new Set(candidates.map((candidate) => candidate.trim()).filter(Boolean))].slice(0, 3);
    queryPlanningUsedLLM = true;
  } catch (error) {
    console.error("Query planning unavailable, using the original query:", error);
  }

  onProgress({
    step: 1,
    stage: "retrieval",
    message: `Searching six evidence providers with ${researchQueries.length} focused quer${researchQueries.length === 1 ? "y" : "ies"}.`,
  });

  const resultsPerQuery = Math.max(3, Math.ceil(maxResults / researchQueries.length));
  const collectAcrossQueries = async (
    search: (researchQuery: string, limit: number, signal?: AbortSignal) => Promise<NormalizedSource[]>
  ) => {
    const settled = await Promise.allSettled(
      researchQueries.map((researchQuery) => search(researchQuery, resultsPerQuery, signal))
    );
    return settled.flatMap((result) => result.status === "fulfilled" ? result.value : []);
  };
  const collectAcrossQueriesSequentially = async (
    search: (researchQuery: string, limit: number, signal?: AbortSignal) => Promise<NormalizedSource[]>
  ) => {
    const collected: NormalizedSource[] = [];
    let failures = 0;
    let lastError: unknown;
    for (const researchQuery of researchQueries) {
      signal?.throwIfAborted();
      try {
        collected.push(...await search(researchQuery, resultsPerQuery, signal));
      } catch (error) {
        failures += 1;
        lastError = error;
        console.error("A rate-limited research query was unavailable:", error);
      }
    }
    if (failures === researchQueries.length) throw lastError;
    return collected;
  };

  const [arxiv, openAlex, ieee, news, github, huggingFace] = await Promise.allSettled([
    collectAcrossQueries(fetchArxivPapers),
    collectAcrossQueriesSequentially(fetchOpenAlexPapers),
    collectAcrossQueries(fetchIeeePapers),
    collectAcrossQueries(fetchTechNews),
    collectAcrossQueries(fetchGithubRepos),
    collectAcrossQueries(fetchHuggingFaceModels),
  ]);
  signal?.throwIfAborted();

  onProgress({
    step: 2,
    stage: "ranking",
    message: "Normalizing records, removing duplicates, and ranking the evidence.",
  });
  const sources = dedupeAndSortSources([
    ...(arxiv.status === "fulfilled" ? arxiv.value : []),
    ...(openAlex.status === "fulfilled" ? openAlex.value : []),
    ...(ieee.status === "fulfilled" ? ieee.value : []),
    ...(news.status === "fulfilled" ? news.value : []),
    ...(github.status === "fulfilled" ? github.value : []),
    ...(huggingFace.status === "fulfilled" ? huggingFace.value : []),
  ]);

  onProgress({
    step: 3,
    stage: "graph",
    message: `Building evidence relationships across ${sources.length} retrieved sources.`,
  });
  const nodes = await buildTopicNodes(query, sources, signal);
  signal?.throwIfAborted();

  onProgress({
    step: 4,
    stage: "synthesis",
    message: "Synthesizing findings and checking consensus, tensions, and evidence gaps.",
  });
  const synthesis = await synthesizeResearch(query, nodes, sources, signal);

  const retrievalAgents: Array<[
    string,
    string,
    PromiseSettledResult<NormalizedSource[]>,
  ]> = [
    ["arxiv", "arXiv Agent", arxiv],
    ["openalex", "OpenAlex Agent", openAlex],
    ["ieee", "IEEE Agent", ieee],
    ["news", "News Agent", news],
    ["github", "GitHub Agent", github],
    ["huggingface", "Hugging Face Agent", huggingFace],
  ];
  const retrievalRuns: AgentRun[] = retrievalAgents.map(([id, name, settled]) => {
    const sourceCount = settled.status === "fulfilled" ? settled.value.length : 0;
    return {
      id,
      name,
      role: "retrieval",
      status: settled.status === "fulfilled" ? "completed" : "partial",
      sourceCount,
      message: settled.status === "fulfilled"
        ? sourceCount
          ? `Retrieved and normalized ${sourceCount} relevant records.`
          : "No matching records returned."
        : errorMessage(settled.reason, "Source was unavailable."),
    };
  });

  const agentRuns: AgentRun[] = [
    {
      id: "query-planner",
      name: "Research Planning Agent",
      role: "analysis",
      status: queryPlanningUsedLLM ? "completed" : "partial",
      sourceCount: researchQueries.length,
      message: queryPlanningUsedLLM
        ? `Expanded the question into ${researchQueries.length} focused research searches.`
        : "Used the original question because AI query planning was unavailable.",
    },
    ...retrievalRuns,
    {
      id: "knowledge-graph",
      name: "Knowledge Graph Agent",
      role: "analysis",
      status: nodes.length ? "completed" : "partial",
      sourceCount: nodes.length,
      message: nodes.length
        ? `Extracted ${nodes.length} evidence-backed concepts and their source relationships.`
        : "No stable evidence-backed concepts could be extracted.",
    },
    {
      id: "synthesis",
      name: "Synthesis & Critic Agent",
      role: "synthesis",
      status: synthesis.usedLLM ? "completed" : "partial",
      message: synthesis.usedLLM
        ? "Synthesized findings, agreements, tensions, implications, and evidence gaps."
        : "Built an evidence-grounded fallback synthesis because the configured LLM was unavailable.",
    },
  ];

  return {
    query,
    generatedAt: new Date().toISOString(),
    nodes,
    sources: sources.map(publicSource),
    summary: synthesis.summary,
    intelligence: {
      insights: synthesis.insights,
      consensus: synthesis.consensus,
      gaps: synthesis.gaps,
      agentRuns,
      usedLLM: synthesis.usedLLM,
    },
  };
}
