#!/usr/bin/env node
import express, { type NextFunction, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { TenantRegistry, type ApiKey } from "./tenants.js";

const META_DB = process.env.BEACON_META_DB ?? "./data/meta.db";
const ORG_DIR = process.env.BEACON_ORG_DIR ?? "./data/orgs";
const ADMIN_TOKEN = process.env.BEACON_ADMIN_TOKEN;
const PORT = Number(process.env.PORT ?? 4000);

const registry = new TenantRegistry({ metaDbPath: META_DB, orgDataDir: ORG_DIR });
const app = express();
app.use(express.json({ limit: "10mb" }));

interface AuthedRequest extends Request {
  apiKey?: ApiKey;
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!ADMIN_TOKEN) {
    res.status(500).json({ error: "BEACON_ADMIN_TOKEN not configured" });
    return;
  }
  const auth = req.header("authorization") ?? "";
  if (auth !== `Bearer ${ADMIN_TOKEN}`) {
    res.status(401).json({ error: "Admin auth required" });
    return;
  }
  next();
}

function requireOrg(scopes: ApiKey["scope"][]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const auth = req.header("authorization") ?? "";
    const match = auth.match(/^Bearer\s+(.+)$/);
    if (!match || !match[1]) {
      res.status(401).json({ error: "Bearer API key required" });
      return;
    }
    const key = registry.resolveKey(match[1]);
    if (!key) {
      res.status(401).json({ error: "Invalid API key" });
      return;
    }
    if (!scopes.includes(key.scope) && key.scope !== "admin") {
      res.status(403).json({ error: `Scope '${key.scope}' lacks required permission` });
      return;
    }
    req.apiKey = key;
    next();
  };
}

const limiter = rateLimit({
  windowMs: 60_000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => (req as AuthedRequest).apiKey?.orgId ?? req.ip ?? "anon",
});

app.get("/healthz", (_req, res) => {
  res.json({ ok: true });
});

app.post("/admin/orgs", requireAdmin, (req, res) => {
  const name = String(req.body?.name ?? "").trim();
  if (!name) {
    res.status(400).json({ error: "name required" });
    return;
  }
  try {
    res.json(registry.createOrg(name));
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.get("/admin/orgs", requireAdmin, (_req, res) => {
  res.json(registry.listOrgs());
});

app.post("/admin/orgs/:orgId/keys", requireAdmin, (req, res) => {
  const scope = req.body?.scope ?? "write";
  if (scope !== "read" && scope !== "write" && scope !== "admin") {
    res.status(400).json({ error: "scope must be read, write, or admin" });
    return;
  }
  try {
    const orgId = String(req.params.orgId);
    const issued = registry.issueApiKey(orgId, scope);
    res.json({ key: issued.key, prefix: issued.record.prefix, scope: issued.record.scope });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post("/v1/ingest", requireOrg(["write", "admin"]), limiter, async (req: AuthedRequest, res) => {
  const sources = req.body?.sources;
  if (!Array.isArray(sources) || sources.length === 0) {
    res.status(400).json({ error: "sources[] required" });
    return;
  }
  try {
    const beacon = registry.getBeacon(req.apiKey!.orgId);
    const result = await beacon.ingest({ sources });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post("/v1/ask", requireOrg(["read", "write", "admin"]), limiter, async (req: AuthedRequest, res) => {
  const question = String(req.body?.question ?? "").trim();
  if (!question) {
    res.status(400).json({ error: "question required" });
    return;
  }
  try {
    const beacon = registry.getBeacon(req.apiKey!.orgId);
    res.json(await beacon.ask(question));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post(
  "/v1/ask/stream",
  requireOrg(["read", "write", "admin"]),
  limiter,
  async (req: AuthedRequest, res) => {
    const question = String(req.body?.question ?? "").trim();
    if (!question) {
      res.status(400).json({ error: "question required" });
      return;
    }
    res.setHeader("content-type", "text/event-stream");
    res.setHeader("cache-control", "no-cache");
    res.setHeader("connection", "keep-alive");
    try {
      const beacon = registry.getBeacon(req.apiKey!.orgId);
      for await (const token of beacon.stream(question)) {
        res.write(`data: ${JSON.stringify({ token })}\n\n`);
      }
      res.write("event: done\ndata: {}\n\n");
      res.end();
    } catch (err) {
      res.write(`event: error\ndata: ${JSON.stringify({ error: (err as Error).message })}\n\n`);
      res.end();
    }
  },
);

const server = app.listen(PORT, () => {
  console.log(`Beacon hosted service listening on http://localhost:${PORT}`);
});

async function shutdown() {
  server.close();
  await registry.closeAll();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
