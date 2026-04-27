# @beacon/store-pgvector

Postgres vector store for Beacon. Uses the `vector` extension (HNSW index) plus `tsvector`/`ts_rank` for BM25 — combined with a weighted sum for hybrid retrieval. Auto-creates the table and indexes on first use.

```ts
import { pgvectorStore } from "@beacon/store-pgvector";
const store = pgvectorStore({
  connectionString: process.env.DATABASE_URL,
  dimensions: 1024,
});
```
