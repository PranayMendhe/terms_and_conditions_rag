# @beacon/llm-gemini

Google Gemini / Vertex AI provider for Beacon. Defaults to `gemini-2.0-flash`.

```ts
import { gemini, geminiEmbeddings } from "@beacon/llm-gemini";
const llm = gemini({ model: "gemini-2.0-flash" });            // GEMINI_API_KEY
const embeddings = geminiEmbeddings();                          // text-embedding-004 (768 dims)

// Vertex AI:
const llmVertex = gemini({ vertexai: true, project: "my-project", location: "us-central1" });
```
