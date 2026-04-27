# @beacon/service

Multi-tenant hosted Beacon service. Manages orgs, API keys, and a per-org SQLite-backed Beacon instance behind a REST + SSE API. Designed for the paid offering — self-host it or run it as your SaaS backend.

## Run

```bash
export BEACON_ADMIN_TOKEN=$(openssl rand -hex 32)
export ANTHROPIC_API_KEY=...
export VOYAGE_API_KEY=...
beacon-service
```

## Provision an org and key

```bash
curl -s :4000/admin/orgs \
  -H "authorization: Bearer $BEACON_ADMIN_TOKEN" \
  -H 'content-type: application/json' \
  -d '{"name":"acme"}'

curl -s :4000/admin/orgs/<orgId>/keys \
  -H "authorization: Bearer $BEACON_ADMIN_TOKEN" \
  -H 'content-type: application/json' \
  -d '{"scope":"write"}'
```

## Use the org key

```bash
curl -s :4000/v1/ingest \
  -H "authorization: Bearer $ORG_KEY" \
  -H 'content-type: application/json' \
  -d '{"sources":["https://acme.com/terms"]}'

curl -s :4000/v1/ask \
  -H "authorization: Bearer $ORG_KEY" \
  -H 'content-type: application/json' \
  -d '{"question":"What is the refund window?"}'
```

Each org gets its own SQLite + sqlite-vec database under `BEACON_ORG_DIR`. Per-key rate limits default to 60 req/min.
