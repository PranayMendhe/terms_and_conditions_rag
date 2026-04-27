import type { Reranker, ScoredChunk } from "@beacon/sdk";

export interface VoyageRerankerOptions {
  apiKey?: string;
  model?: string;
}

const DEFAULT_MODEL = "rerank-2";

export function voyageReranker(opts: VoyageRerankerOptions = {}): Reranker {
  const apiKey = opts.apiKey ?? process.env.VOYAGE_API_KEY;
  if (!apiKey) throw new Error("VOYAGE_API_KEY is required for voyageReranker");
  const model = opts.model ?? DEFAULT_MODEL;

  return {
    name: "voyage-rerank",
    async rerank(query, chunks, topK) {
      if (chunks.length === 0) return chunks;
      const res = await fetch("https://api.voyageai.com/v1/rerank", {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          query,
          documents: chunks.map((c) => c.text),
          model,
          top_k: topK,
        }),
      });
      if (!res.ok) throw new Error(`Voyage rerank failed: ${res.status} ${await res.text()}`);
      const json = (await res.json()) as {
        data: { index: number; relevance_score: number }[];
      };
      const out: ScoredChunk[] = [];
      for (const r of json.data) {
        const c = chunks[r.index];
        if (c) out.push({ ...c, score: r.relevance_score });
      }
      return out;
    },
  };
}
