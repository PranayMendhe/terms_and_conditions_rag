import { chunkDocument, type ChunkerOptions } from "./chunk/index.js";
import { loadSources } from "./ingest/index.js";
import { mmr } from "./retrieval/index.js";
import { DEFAULT_SYSTEM_PROMPT, buildUserPrompt, extractCitedIndices } from "./prompt.js";
import type {
  EmbeddingProvider,
  LLMProvider,
  Reranker,
  VectorStore,
} from "./providers.js";
import type {
  Answer,
  AskOptions,
  Citation,
  EmbeddedChunk,
  IngestOptions,
  ScoredChunk,
} from "./types.js";

export interface BeaconConfig {
  llm: LLMProvider;
  embeddings: EmbeddingProvider;
  store: VectorStore;
  reranker?: Reranker;
  chunker?: ChunkerOptions;
  defaults?: {
    topK?: number;
    minScore?: number;
    candidateK?: number;
  };
}

export interface Beacon {
  ingest(opts: IngestOptions): Promise<{ documents: number; chunks: number }>;
  ask(question: string, opts?: AskOptions): Promise<Answer>;
  stream(question: string, opts?: AskOptions): AsyncIterable<string>;
  close(): Promise<void>;
}

const DEFAULT_TOP_K = 5;
const DEFAULT_CANDIDATE_K = 20;
const DEFAULT_MIN_SCORE = 0.25;
const REFUSAL = "I don't have that information in the policy documents.";

export function createBeacon(config: BeaconConfig): Beacon {
  const topK = config.defaults?.topK ?? DEFAULT_TOP_K;
  const candidateK = config.defaults?.candidateK ?? DEFAULT_CANDIDATE_K;
  const minScore = config.defaults?.minScore ?? DEFAULT_MIN_SCORE;

  async function retrieve(question: string, opts?: AskOptions): Promise<ScoredChunk[]> {
    const [embedding] = await config.embeddings.embed([question]);
    if (!embedding) throw new Error("Embedding provider returned no vector");
    const candidates = await config.store.query({
      embedding,
      text: question,
      k: candidateK,
      ...(opts?.filter ? { filter: opts.filter } : {}),
    });
    const passing = candidates.filter((c) => c.score >= (opts?.minScore ?? minScore));
    const k = opts?.topK ?? topK;
    if (config.reranker && passing.length > 0) {
      return await config.reranker.rerank(question, passing, k);
    }
    return mmr(passing, k);
  }

  function toCitations(chunks: ScoredChunk[], answerText: string): Citation[] {
    const cited = new Set(extractCitedIndices(answerText));
    const indices = cited.size > 0 ? [...cited] : chunks.map((_, i) => i + 1);
    return indices
      .map((i) => chunks[i - 1])
      .filter((c): c is ScoredChunk => Boolean(c))
      .map((c) => ({
        chunkId: c.id,
        source: c.source,
        snippet: c.text.length > 280 ? c.text.slice(0, 280) + "…" : c.text,
        score: c.score,
      }));
  }

  return {
    async ingest(opts) {
      const docs = await loadSources(opts);
      let total = 0;
      for (const doc of docs) {
        const chunks = chunkDocument(doc, config.chunker);
        if (chunks.length === 0) continue;
        const embeddings = await config.embeddings.embed(chunks.map((c) => c.text));
        const embedded: EmbeddedChunk[] = chunks.map((c, i) => ({
          ...c,
          embedding: embeddings[i] ?? [],
        }));
        await config.store.upsert(embedded);
        total += chunks.length;
      }
      return { documents: docs.length, chunks: total };
    },

    async ask(question, opts) {
      const chunks = await retrieve(question, opts);
      if (chunks.length === 0) {
        return { text: REFUSAL, citations: [], refused: true, reason: "no_relevant_chunks" };
      }
      const completion = await config.llm.complete({
        messages: [
          { role: "system", content: opts?.systemPrompt ?? DEFAULT_SYSTEM_PROMPT },
          { role: "user", content: buildUserPrompt(question, chunks) },
        ],
        cacheableSystemPrompt: true,
      });
      const refused = completion.text.trim().startsWith(REFUSAL);
      return {
        text: completion.text,
        citations: refused ? [] : toCitations(chunks, completion.text),
        refused,
        ...(refused ? { reason: "model_refused" } : {}),
      };
    },

    async *stream(question, opts) {
      const chunks = await retrieve(question, opts);
      if (chunks.length === 0) {
        yield REFUSAL;
        return;
      }
      if (!config.llm.stream) {
        const completion = await config.llm.complete({
          messages: [
            { role: "system", content: opts?.systemPrompt ?? DEFAULT_SYSTEM_PROMPT },
            { role: "user", content: buildUserPrompt(question, chunks) },
          ],
          cacheableSystemPrompt: true,
        });
        yield completion.text;
        return;
      }
      yield* config.llm.stream({
        messages: [
          { role: "system", content: opts?.systemPrompt ?? DEFAULT_SYSTEM_PROMPT },
          { role: "user", content: buildUserPrompt(question, chunks) },
        ],
        cacheableSystemPrompt: true,
      });
    },

    async close() {
      await config.store.close?.();
    },
  };
}
