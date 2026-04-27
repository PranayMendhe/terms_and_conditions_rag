import { Pinecone } from "@pinecone-database/pinecone";
import type {
  EmbeddedChunk,
  ScoredChunk,
  VectorStore,
  VectorStoreQuery,
} from "@beacon/sdk";

export interface PineconeStoreOptions {
  apiKey?: string;
  indexName: string;
  namespace?: string;
}

export function pineconeStore(opts: PineconeStoreOptions): VectorStore {
  const client = new Pinecone({ apiKey: opts.apiKey ?? process.env.PINECONE_API_KEY ?? "" });
  const index = client.index(opts.indexName);
  const ns = opts.namespace ? index.namespace(opts.namespace) : index;

  return {
    name: "pinecone",
    async upsert(chunks: EmbeddedChunk[]) {
      await ns.upsert(
        chunks.map((c) => ({
          id: c.id,
          values: c.embedding,
          metadata: {
            document_id: c.documentId,
            source: c.source,
            ordinal: c.ordinal,
            text: c.text,
            ...(c.metadata
              ? Object.fromEntries(
                  Object.entries(c.metadata).map(([k, v]) => [k, String(v)]),
                )
              : {}),
          },
        })),
      );
    },
    async query(q: VectorStoreQuery): Promise<ScoredChunk[]> {
      const res = await ns.query({
        vector: q.embedding,
        topK: q.k,
        includeMetadata: true,
      });
      return (res.matches ?? [])
        .filter((m) => m.metadata)
        .map((m) => {
          const md = m.metadata as Record<string, unknown> & {
            document_id: string;
            source: string;
            ordinal: number;
            text: string;
          };
          return {
            id: m.id,
            documentId: md.document_id,
            source: md.source,
            ordinal: Number(md.ordinal),
            text: md.text,
            score: m.score ?? 0,
          };
        });
    },
    async deleteByDocumentId(documentId: string) {
      await ns.deleteMany({ filter: { document_id: { $eq: documentId } } });
    },
  };
}
