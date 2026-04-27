import { QdrantClient } from "@qdrant/js-client-rest";
import type {
  EmbeddedChunk,
  ScoredChunk,
  VectorStore,
  VectorStoreQuery,
} from "@beacon/sdk";

export interface QdrantStoreOptions {
  url?: string;
  apiKey?: string;
  collection: string;
  dimensions: number;
}

function pointId(id: string): string {
  return id;
}

export function qdrantStore(opts: QdrantStoreOptions): VectorStore {
  const apiKey = opts.apiKey ?? process.env.QDRANT_API_KEY;
  const client = new QdrantClient({
    url: opts.url ?? process.env.QDRANT_URL ?? "http://localhost:6333",
    ...(apiKey ? { apiKey } : {}),
  });
  let initPromise: Promise<void> | undefined;

  async function init() {
    if (initPromise) return initPromise;
    initPromise = (async () => {
      const collections = await client.getCollections();
      if (collections.collections.some((c) => c.name === opts.collection)) return;
      await client.createCollection(opts.collection, {
        vectors: { size: opts.dimensions, distance: "Cosine" },
      });
      await client.createPayloadIndex(opts.collection, {
        field_name: "document_id",
        field_schema: "keyword",
      });
    })();
    return initPromise;
  }

  return {
    name: "qdrant",
    async upsert(chunks: EmbeddedChunk[]) {
      await init();
      await client.upsert(opts.collection, {
        wait: true,
        points: chunks.map((c) => ({
          id: pointId(c.id),
          vector: c.embedding,
          payload: {
            chunk_id: c.id,
            document_id: c.documentId,
            source: c.source,
            ordinal: c.ordinal,
            text: c.text,
            metadata: c.metadata ?? null,
          },
        })),
      });
    },
    async query(q: VectorStoreQuery): Promise<ScoredChunk[]> {
      await init();
      const res = await client.search(opts.collection, {
        vector: q.embedding,
        limit: q.k,
        with_payload: true,
      });
      return res.map((r) => {
        const p = r.payload as {
          chunk_id: string;
          document_id: string;
          source: string;
          ordinal: number;
          text: string;
          metadata: Record<string, unknown> | null;
        };
        return {
          id: p.chunk_id,
          documentId: p.document_id,
          source: p.source,
          ordinal: p.ordinal,
          text: p.text,
          ...(p.metadata ? { metadata: p.metadata } : {}),
          score: r.score,
        };
      });
    },
    async deleteByDocumentId(documentId: string) {
      await init();
      await client.delete(opts.collection, {
        filter: { must: [{ key: "document_id", match: { value: documentId } }] },
      });
    },
  };
}
