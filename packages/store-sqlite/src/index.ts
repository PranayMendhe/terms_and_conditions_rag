import Database, { type Database as DB } from "better-sqlite3";
import * as sqliteVec from "sqlite-vec";
import type {
  EmbeddedChunk,
  ScoredChunk,
  VectorStore,
  VectorStoreQuery,
} from "@beacon/sdk";

export interface SqliteStoreOptions {
  path: string;
  dimensions: number;
  vectorWeight?: number;
  bm25Weight?: number;
}

export function sqliteStore(opts: SqliteStoreOptions): VectorStore {
  const db = new Database(opts.path);
  sqliteVec.load(db);
  db.pragma("journal_mode = WAL");

  const dim = opts.dimensions;
  const vectorWeight = opts.vectorWeight ?? 0.6;
  const bm25Weight = opts.bm25Weight ?? 0.4;

  db.exec(`
    CREATE TABLE IF NOT EXISTS chunks (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL,
      source TEXT NOT NULL,
      ordinal INTEGER NOT NULL,
      text TEXT NOT NULL,
      metadata TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_chunks_document ON chunks(document_id);
  `);

  db.exec(`
    CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5(
      id UNINDEXED,
      text,
      content=''
    );
  `);

  db.exec(`
    CREATE VIRTUAL TABLE IF NOT EXISTS chunks_vec USING vec0(
      id TEXT PRIMARY KEY,
      embedding FLOAT[${dim}]
    );
  `);

  const insertChunk = db.prepare(
    "INSERT OR REPLACE INTO chunks (id, document_id, source, ordinal, text, metadata) VALUES (?, ?, ?, ?, ?, ?)",
  );
  const insertFts = db.prepare("INSERT INTO chunks_fts (id, text) VALUES (?, ?)");
  const deleteFts = db.prepare("DELETE FROM chunks_fts WHERE id = ?");
  const insertVec = db.prepare("INSERT OR REPLACE INTO chunks_vec (id, embedding) VALUES (?, ?)");
  const getChunk = db.prepare("SELECT id, document_id as documentId, source, ordinal, text, metadata FROM chunks WHERE id = ?");

  function rowToChunk(row: {
    id: string;
    documentId: string;
    source: string;
    ordinal: number;
    text: string;
    metadata: string | null;
  }): Omit<ScoredChunk, "score"> {
    return {
      id: row.id,
      documentId: row.documentId,
      source: row.source,
      ordinal: row.ordinal,
      text: row.text,
      ...(row.metadata ? { metadata: JSON.parse(row.metadata) } : {}),
    };
  }

  return {
    name: "sqlite-vec",

    async upsert(chunks: EmbeddedChunk[]) {
      const tx = db.transaction((items: EmbeddedChunk[]) => {
        for (const c of items) {
          insertChunk.run(
            c.id,
            c.documentId,
            c.source,
            c.ordinal,
            c.text,
            c.metadata ? JSON.stringify(c.metadata) : null,
          );
          deleteFts.run(c.id);
          insertFts.run(c.id, c.text);
          insertVec.run(c.id, Buffer.from(new Float32Array(c.embedding).buffer));
        }
      });
      tx(chunks);
    },

    async query(q: VectorStoreQuery): Promise<ScoredChunk[]> {
      const k = q.k;

      const vecRows = db
        .prepare(
          `SELECT id, distance FROM chunks_vec WHERE embedding MATCH ? AND k = ? ORDER BY distance`,
        )
        .all(Buffer.from(new Float32Array(q.embedding).buffer), k * 2) as {
        id: string;
        distance: number;
      }[];

      let ftsRows: { id: string; rank: number }[] = [];
      if (q.text) {
        const ftsQuery = sanitiseFtsQuery(q.text);
        if (ftsQuery) {
          try {
            ftsRows = db
              .prepare(
                `SELECT id, rank FROM chunks_fts WHERE chunks_fts MATCH ? ORDER BY rank LIMIT ?`,
              )
              .all(ftsQuery, k * 2) as { id: string; rank: number }[];
          } catch {
            ftsRows = [];
          }
        }
      }

      const scores = new Map<string, number>();
      const vecMax = vecRows[0]?.distance ?? 1;
      const vecMin = vecRows.at(-1)?.distance ?? 0;
      const vecRange = vecMax - vecMin || 1;
      for (const r of vecRows) {
        const sim = 1 - (r.distance - vecMin) / vecRange;
        scores.set(r.id, (scores.get(r.id) ?? 0) + vectorWeight * sim);
      }

      const ftsMin = ftsRows.at(-1)?.rank ?? 0;
      const ftsMax = ftsRows[0]?.rank ?? 1;
      const ftsRange = ftsMax - ftsMin || 1;
      for (const r of ftsRows) {
        const norm = 1 - (r.rank - ftsMin) / ftsRange;
        scores.set(r.id, (scores.get(r.id) ?? 0) + bm25Weight * norm);
      }

      const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]).slice(0, k);
      const out: ScoredChunk[] = [];
      for (const [id, score] of ranked) {
        const row = getChunk.get(id) as Parameters<typeof rowToChunk>[0] | undefined;
        if (!row) continue;
        out.push({ ...rowToChunk(row), score });
      }
      return out;
    },

    async deleteByDocumentId(documentId: string) {
      const ids = db
        .prepare("SELECT id FROM chunks WHERE document_id = ?")
        .all(documentId) as { id: string }[];
      const tx = db.transaction(() => {
        for (const { id } of ids) {
          deleteFts.run(id);
          db.prepare("DELETE FROM chunks_vec WHERE id = ?").run(id);
        }
        db.prepare("DELETE FROM chunks WHERE document_id = ?").run(documentId);
      });
      tx();
    },

    close() {
      db.close();
    },
  };
}

function sanitiseFtsQuery(q: string): string | null {
  const tokens = q.toLowerCase().match(/[a-z0-9]{2,}/g) ?? [];
  if (tokens.length === 0) return null;
  return tokens.map((t) => `"${t}"`).join(" OR ");
}
