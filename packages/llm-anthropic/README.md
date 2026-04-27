# @beacon/llm-anthropic

Anthropic Claude provider for Beacon. Embeddings via Voyage (Anthropic's recommended embeddings).

```ts
import { anthropic, anthropicEmbeddings } from "@beacon/llm-anthropic";
const llm = anthropic({ model: "claude-opus-4-7" });
const embeddings = anthropicEmbeddings();   // requires VOYAGE_API_KEY
```

Prompt caching is automatically applied to the system prompt.
