import type { NormalizedSource } from "../../shared/research";
import { fetchWithTimeout } from "../utils/fetchWithTimeout";
import {
  normalizeArxivEntry,
  scoreFreshness,
  scoreRelevance,
} from "../utils/normalize";

interface OpenAlexWork {
  id?: string;
  title?: string;
  display_name?: string;
  publication_date?: string;
  doi?: string;
  primary_location?: { landing_page_url?: string };
  abstract_inverted_index?: Record<string, number[]>;
  concepts?: Array<{ display_name?: string; score?: number }>;
}

function abstractFromIndex(index: Record<string, number[]> | undefined): string {
  if (!index) return "";
  return Object.entries(index)
    .flatMap(([word, positions]) => positions.map((position) => ({ word, position })))
    .sort((a, b) => a.position - b.position)
    .map(({ word }) => word)
    .join(" ")
    .slice(0, 4_000);
}

export async function fetchOpenAlexPapers(
  query: string,
  maxResults = 10,
  signal?: AbortSignal
): Promise<NormalizedSource[]> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return [];

  const url = new URL("https://api.openalex.org/works");
  url.searchParams.set("search", cleanQuery);
  url.searchParams.set("per-page", String(Math.max(1, Math.min(maxResults, 25))));
  url.searchParams.set("select", [
    "id",
    "title",
    "display_name",
    "publication_date",
    "doi",
    "primary_location",
    "abstract_inverted_index",
    "concepts",
  ].join(","));
  const contactEmail = process.env.OPENALEX_EMAIL?.trim();
  if (contactEmail) url.searchParams.set("mailto", contactEmail);

  const requestOptions: RequestInit = {
    signal,
    headers: {
      Accept: "application/json",
      "User-Agent": "MARA-Research-Intelligence/1.0",
    },
  };
  let response = await fetchWithTimeout(url, requestOptions, 20_000);
  if (response.status === 429) {
    const retryAfterSeconds = Math.min(Number(response.headers.get("retry-after") ?? 1) || 1, 3);
    await new Promise((resolve) => setTimeout(resolve, retryAfterSeconds * 1_000));
    response = await fetchWithTimeout(url, requestOptions, 20_000);
  }
  if (!response.ok) {
    throw new Error(`OpenAlex request failed: ${response.status} ${response.statusText}`);
  }

  const data = await response.json() as { results?: OpenAlexWork[] };
  const works = Array.isArray(data.results) ? data.results : [];
  return works.map((work) => {
    const title = String(work.title ?? work.display_name ?? "Untitled");
    const snippet = abstractFromIndex(work.abstract_inverted_index);
    const publishedAt = String(work.publication_date ?? "");
    const workUrl = String(
      work.primary_location?.landing_page_url ??
      work.doi ??
      work.id ??
      ""
    );
    const conceptTags = (work.concepts ?? [])
      .filter((concept) => Number(concept.score ?? 0) >= 0.3)
      .map((concept) => String(concept.display_name ?? "").trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 8);
    const normalized = normalizeArxivEntry({
      title,
      summary: snippet,
      published: publishedAt,
      url: workUrl,
      id: work.id,
    });

    return {
      ...normalized,
      source: "OpenAlex",
      tags: [...new Set([...normalized.tags, ...conceptTags])],
      relevance: scoreRelevance(`${title} ${snippet} ${conceptTags.join(" ")}`, cleanQuery),
      freshness: scoreFreshness(publishedAt),
      raw: work,
    };
  });
}
