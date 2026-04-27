# @beacon/store-sqlite

SQLite vector store for Beacon. Uses `sqlite-vec` for vector similarity and FTS5 for BM25; combines them with a weighted sum for hybrid retrieval.

```ts
import { sqliteStore } from "@beacon/store-sqlite";
const store = sqliteStore({ path: "./beacon.db", dimensions: 1024 });
```

Zero infra — perfect for self-hosters and small/medium policy corpora.
