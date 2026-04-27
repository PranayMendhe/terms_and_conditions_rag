# @beacon/rerank-voyage

Voyage `rerank-2` reranker for Beacon. Plug it into `createBeacon({ reranker })` and the SDK will rerank the candidates returned by the vector store before sending them to the LLM.

```ts
import { voyageReranker } from "@beacon/rerank-voyage";
const reranker = voyageReranker();   // requires VOYAGE_API_KEY
```
