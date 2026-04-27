export interface Document {
  id: string;
  source: string;
  text: string;
  metadata?: Record<string, unknown>;
}

export interface Chunk {
  id: string;
  documentId: string;
  source: string;
  text: string;
  ordinal: number;
  metadata?: Record<string, unknown>;
}

export interface EmbeddedChunk extends Chunk {
  embedding: number[];
}

export interface ScoredChunk extends Chunk {
  score: number;
}

export interface Citation {
  chunkId: string;
  source: string;
  snippet: string;
  score: number;
}

export interface Answer {
  text: string;
  citations: Citation[];
  refused: boolean;
  reason?: string;
}

export interface AskOptions {
  topK?: number;
  minScore?: number;
  filter?: Record<string, unknown>;
  systemPrompt?: string;
}

export interface IngestOptions {
  sources: (string | { source: string; text: string })[];
  metadata?: Record<string, unknown>;
}
