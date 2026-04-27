# Beacon

RAG SDK for organisational policy & terms-and-conditions question answering.

Beacon ingests your T&C, privacy, refund, shipping, and policy documents and answers customer questions with citations — so customers self-serve instead of calling support.

## Why

Most users never read T&Cs. When they need an answer, they can't find it and end up emailing or calling support — costing time and money. Beacon turns those documents into a Q&A endpoint that any developer can drop into their backend (or any site, via the chat widget) in a few minutes.

## Quick start

```bash
npm install @beacon/sdk @beacon/store-sqlite @beacon/llm-anthropic
```

```ts
import { createBeacon } from "@beacon/sdk";
import { sqliteStore } from "@beacon/store-sqlite";
import { anthropic, anthropicEmbeddings } from "@beacon/llm-anthropic";

const beacon = createBeacon({
  llm: anthropic({ model: "claude-opus-4-7" }),
  embeddings: anthropicEmbeddings(),
  store: sqliteStore({ path: "./beacon.db", dimensions: 1024 }),
});

await beacon.ingest({ sources: ["./policies/terms.md", "./policies/refunds.pdf"] });
const { text, citations, refused } = await beacon.ask("How long is the return window?");
```

## Packages

### Core
| Package | Purpose |
|---|---|
| [`@beacon/sdk`](packages/sdk) | Orchestration, ingestion, hybrid retrieval, citations, refusal guard |
| [`@beacon/eval`](packages/eval) | Golden-set eval harness + `beacon-eval` CLI |

### LLM providers
| Package | Models |
|---|---|
| [`@beacon/llm-anthropic`](packages/llm-anthropic) | Claude (with prompt caching) + Voyage embeddings |
| [`@beacon/llm-openai`](packages/llm-openai) | GPT family + `text-embedding-3` |
| [`@beacon/llm-ollama`](packages/llm-ollama) | Local models via Ollama (defaults to `nomic-embed-text` for embeddings) |
| [`@beacon/llm-bedrock`](packages/llm-bedrock) | AWS Bedrock (Converse API + Titan embeddings) |
| [`@beacon/llm-gemini`](packages/llm-gemini) | Google Gemini / Vertex AI |
| [`@beacon/llm-azure-openai`](packages/llm-azure-openai) | Azure OpenAI deployments |
| [`@beacon/llm-openai-compat`](packages/llm-openai-compat) | Groq, Together, Fireworks, vLLM, LM Studio, etc. |

### Vector stores
| Package | Notes |
|---|---|
| [`@beacon/store-sqlite`](packages/store-sqlite) | SQLite + sqlite-vec + FTS5 (default, zero infra) |
| [`@beacon/store-pgvector`](packages/store-pgvector) | Postgres + pgvector + tsvector |
| [`@beacon/store-qdrant`](packages/store-qdrant) | Qdrant via REST |
| [`@beacon/store-pinecone`](packages/store-pinecone) | Pinecone serverless |

### Reranking & frontends & service
| Package | Purpose |
|---|---|
| [`@beacon/rerank-voyage`](packages/rerank-voyage) | Voyage `rerank-2` post-retrieval reranker |
| [`@beacon/widget`](packages/widget) | Embeddable Web Component + React chat widget |
| [`@beacon/service`](packages/service) | Multi-tenant hosted backend (orgs, API keys, rate limiting) |

## Try the reference server

```bash
git clone https://github.com/your-org/beacon
cd beacon
pnpm install && pnpm build

export ANTHROPIC_API_KEY=...
export VOYAGE_API_KEY=...
pnpm --filter @beacon/example-server ingest \
  examples/server/policies/refunds.md examples/server/policies/shipping.md
pnpm --filter @beacon/example-server start
```

## Eval the golden set

```bash
pnpm --filter @beacon/eval build
node packages/eval/dist/cli.js \
  examples/server/dist/beacon-instance.js \
  examples/server/eval/golden.yaml
```

## License

Apache-2.0.
