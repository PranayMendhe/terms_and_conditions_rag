# @beacon/llm-ollama

Ollama (local) provider for Beacon. Defaults to `llama3.1:8b` for completions and `nomic-embed-text` (768 dims) for embeddings.

```ts
import { ollama, ollamaEmbeddings } from "@beacon/llm-ollama";
const llm = ollama({ model: "llama3.1:8b" });
const embeddings = ollamaEmbeddings();
```

Make sure Ollama is running (`ollama serve`) and the models are pulled.
