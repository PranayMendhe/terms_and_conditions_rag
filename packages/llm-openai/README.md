# @beacon/llm-openai

OpenAI provider for Beacon. Defaults to `gpt-4o-mini` for completions and `text-embedding-3-small` (1536 dims) for embeddings.

```ts
import { openai, openaiEmbeddings } from "@beacon/llm-openai";
const llm = openai({ model: "gpt-4o-mini" });
const embeddings = openaiEmbeddings();
```
