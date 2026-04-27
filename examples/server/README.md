# Beacon example server

A reference Express app that wires `@beacon/sdk` to the SQLite store and Anthropic provider.

## Run

From the repo root:

```bash
pnpm install
pnpm build

export ANTHROPIC_API_KEY=sk-ant-...
export VOYAGE_API_KEY=pa-...

# index the sample policies
pnpm --filter @beacon/example-server ingest \
  examples/server/policies/refunds.md \
  examples/server/policies/shipping.md

# start the server
pnpm --filter @beacon/example-server start
```

## Try it

```bash
curl -s http://localhost:3000/ask \
  -H 'content-type: application/json' \
  -d '{"question":"How long do I have to return an item?"}' | jq

curl -N http://localhost:3000/ask/stream \
  -H 'content-type: application/json' \
  -d '{"question":"How much does overnight shipping cost?"}'
```

## Endpoints

- `GET  /healthz`
- `POST /ingest` — `{ sources: string[] }` (file paths or URLs)
- `POST /ask` — `{ question: string }` → `{ text, citations[], refused }`
- `POST /ask/stream` — Server-Sent Events stream of tokens
