# @beacon/store-pinecone

Pinecone vector store for Beacon.

```ts
import { pineconeStore } from "@beacon/store-pinecone";
const store = pineconeStore({
  apiKey: process.env.PINECONE_API_KEY,
  indexName: "beacon",
  namespace: "acme",
});
```

The Pinecone index must already exist with the right dimension count.
