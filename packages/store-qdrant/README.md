# @beacon/store-qdrant

Qdrant vector store for Beacon. Auto-creates the collection on first use.

```ts
import { qdrantStore } from "@beacon/store-qdrant";
const store = qdrantStore({
  url: process.env.QDRANT_URL,
  apiKey: process.env.QDRANT_API_KEY,
  collection: "beacon",
  dimensions: 1024,
});
```
