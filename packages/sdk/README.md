# @beacon/sdk

Core RAG SDK. Wires an embedding provider, a vector store, and an LLM provider into a `Beacon` you can `ingest()` documents into and `ask()` questions of. Returns answers with citations and refuses when the question isn't covered by your documents.

```ts
import { createBeacon } from "@beacon/sdk";
const beacon = createBeacon({ llm, embeddings, store, reranker /* optional */ });
await beacon.ingest({ sources: ["./policies/terms.md"] });
const { text, citations, refused } = await beacon.ask("How long is the return window?");
```

See the repo root for provider/store packages.
