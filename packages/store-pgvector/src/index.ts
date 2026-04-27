import { Pool, type PoolConfig } from "pg";
import type {
  EmbeddedChunk,
  ScoredChunk,
  VectorStore,
  VectorStoreQuery,
} from "@beacon/sdk";

export interface PgvectorStoreOptions {
  connectionString?: string;
  pool?: Pool;
  poolConfig?: PoolConfig;
  table?: string;
  dimensions: number;
  vectorWeight?: number;
  bm25Weight?: number;
}

export function pgvectorStore(opts: PgvectorStoreOptions): VectorStore {
  const pool =
    opts.pool ??
    new Pool(
      opts.poolConfig ?? {
        connectionString: opts.connectionString ?? process.env.DATABASE_URL,
      },
    );
  const table = opts.table ?? "beacon_chunks";
  const vectorWeight = opts.vectorWeight ?? 0.6;
  const bm25Weight = opts.bm25Weight ?? 0.4;
  let initPromise: Promise<void> | undefined;

  async function init() {
    if (initPromise) return initPromise;
    initPromise = (async () => {
      await pool.query("CREATE EXTENSION IF NOT EXISTS vector");
      await pool.query(`
        CREATE TABLE IF NOT EXISTS ${table} (
          id text PRIMARY KEY,
          document_id text NOT NULL,
          source text NOT NULL,
          ordinal integer NOT NULL,
          text text NOT NULL,
          metadata jsonb,
          embedding vector(${opts.dimensions}),
          tsv tsvector
        );
        CREATE INDEX IF NOT EXISTS ${table}_doc_idx ON ${table}(document_id);
        CREATE INDEX IF NOT EXISTS ${table}_tsv_idx ON ${table} USING GIN(tsv);
        CREATE INDEX IF NOT EXISTS ${table}_emb_idx ON ${table}
          USING hnsw (embedding vector_cosine_ops);
      `);
    })();
    return initPromise;
  }

  function vecLiteral(v: number[]): string {
    return `[${v.join(",")}]`;
  }

  return {
    name: "pgvector",
    async upsert(chunks: EmbeddedChunk[]) {
      await init();
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        for (const c of chunks) {
          await client.query(
            `INSERT INTO ${table} (id, document_id, source, ordinal, text, metadata, embedding, tsv)
             VALUES ($1, $2, $3, $4, $5, $6, $7::vector, to_tsvector('english', $5))
             ON CONFLICT (id) DO UPDATE SET
               document_id = EXCLUDED.document_id,
               source = EXCLUDED.source,
               ordinal = EXCLUDED.ordinal,
               text = EXCLUDED.text,
               metadata = EXCLUDED.metadata,
               embedding = EXCLUDED.embedding,
               tsv = EXCLUDED.tsv`,
            [
              c.id,
              c.documentId,
              c.source,
              c.ordinal,
              c.text,
              c.metadata ?? null,
              vecLiteral(c.embedding),
            ],
          );
        }
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    },
    async query(q: VectorStoreQuery): Promise<ScoredChunk[]> {
      await init();
      const k = q.k;
      const ftsQuery = q.text
        ? q.text.toLowerCase().match(/[a-z0-9]{2,}/g)?.join(" | ") ?? null
        : null;
      const sql = `
        WITH vec AS (
          SELECT id, 1 - (embedding <=> $1::vector) AS sim
          FROM ${table}
          ORDER BY embedding <=> $1::vector
          LIMIT $2
        ),
        fts AS (
          SELECT id, ts_rank(tsv, query) AS rnk
          FROM ${table}, plainto_tsquery('english', COALESCE($3, '')) AS query
          WHERE $3 IS NOT NULL AND tsv @@ query
          LIMIT $2
        ),
        combined AS (
          SELECT id, $4::float * sim AS score FROM vec
          UNION ALL
          SELECT id, $5::float * rnk AS score FROM fts
        ),
        agg AS (
          SELECT id, SUM(score) AS score FROM combined GROUP BY id
        )
        SELECT c.id, c.document_id AS "documentId", c.source, c.ordinal, c.text, c.metadata, agg.score
        FROM agg JOIN ${table} c ON c.id = agg.id
        ORDER BY agg.score DESC
        LIMIT $6
      `;
      const res = await pool.query(sql, [
        vecLiteral(q.embedding),
        k * 2,
        ftsQuery,
        vectorWeight,
        bm25Weight,
        k,
      ]);
      return res.rows.map((r) => ({
        id: r.id,
        documentId: r.documentId,
        source: r.source,
        ordinal: r.ordinal,
        text: r.text,
        ...(r.metadata ? { metadata: r.metadata } : {}),
        score: Number(r.score),
      }));
    },
    async deleteByDocumentId(documentId: string) {
      await init();
      await pool.query(`DELETE FROM ${table} WHERE document_id = $1`, [documentId]);
    },
    async close() {
      if (!opts.pool) await pool.end();
    },
  };
}
