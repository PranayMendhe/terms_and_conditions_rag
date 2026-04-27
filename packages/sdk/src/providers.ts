import type { Chunk, EmbeddedChunk, ScoredChunk } from "./types.js";

export interface LLMMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface CompletionRequest {
  messages: LLMMessage[];
  maxTokens?: number;
  temperature?: number;
  cacheableSystemPrompt?: boolean;
}

export interface Completion {
  text: string;
  inputTokens?: number;
  outputTokens?: number;
}

export interface LLMProvider {
  readonly name: string;
  complete(req: CompletionRequest): Promise<Completion>;
  stream?(req: CompletionRequest): AsyncIterable<string>;
}

export interface EmbeddingProvider {
  readonly name: string;
  readonly dimensions: number;
  embed(texts: string[]): Promise<number[][]>;
}

export interface VectorStoreQuery {
  embedding: number[];
  text?: string;
  k: number;
  filter?: Record<string, unknown>;
}

export interface VectorStore {
  readonly name: string;
  upsert(chunks: EmbeddedChunk[]): Promise<void>;
  query(q: VectorStoreQuery): Promise<ScoredChunk[]>;
  deleteByDocumentId?(documentId: string): Promise<void>;
  close?(): Promise<void> | void;
}

export interface Loader {
  canHandle(source: string): boolean;
  load(source: string): Promise<{ source: string; text: string }[]>;
}

export interface Reranker {
  readonly name: string;
  rerank(query: string, chunks: ScoredChunk[], topK: number): Promise<ScoredChunk[]>;
}

export type { Chunk, EmbeddedChunk, ScoredChunk };
