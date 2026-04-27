import Database, { type Database as DB } from "better-sqlite3";
import { createBeacon, type Beacon } from "@beacon/sdk";
import { sqliteStore } from "@beacon/store-sqlite";
import { anthropic, anthropicEmbeddings } from "@beacon/llm-anthropic";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { randomBytes, createHash } from "node:crypto";

export interface Org {
  id: string;
  name: string;
  createdAt: number;
}

export interface ApiKey {
  id: string;
  orgId: string;
  prefix: string;
  hashed: string;
  scope: "read" | "write" | "admin";
  createdAt: number;
}

export interface ServiceOptions {
  metaDbPath: string;
  orgDataDir: string;
  embeddingDimensions?: number;
  model?: string;
}

const DEFAULT_DIMS = 1024;

export class TenantRegistry {
  private readonly db: DB;
  private readonly cache = new Map<string, Beacon>();
  private readonly opts: Required<Pick<ServiceOptions, "embeddingDimensions" | "model">> & ServiceOptions;

  constructor(opts: ServiceOptions) {
    mkdirSync(dirname(opts.metaDbPath), { recursive: true });
    mkdirSync(opts.orgDataDir, { recursive: true });
    this.db = new Database(opts.metaDbPath);
    this.db.pragma("journal_mode = WAL");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS orgs (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS api_keys (
        id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
        prefix TEXT NOT NULL,
        hashed TEXT NOT NULL UNIQUE,
        scope TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_keys_org ON api_keys(org_id);
    `);
    this.opts = {
      ...opts,
      embeddingDimensions: opts.embeddingDimensions ?? DEFAULT_DIMS,
      model: opts.model ?? "claude-opus-4-7",
    };
  }

  createOrg(name: string): Org {
    const id = `org_${randomBytes(8).toString("hex")}`;
    const createdAt = Date.now();
    this.db.prepare("INSERT INTO orgs (id, name, created_at) VALUES (?, ?, ?)").run(id, name, createdAt);
    return { id, name, createdAt };
  }

  listOrgs(): Org[] {
    return this.db
      .prepare("SELECT id, name, created_at as createdAt FROM orgs ORDER BY created_at")
      .all() as Org[];
  }

  issueApiKey(orgId: string, scope: ApiKey["scope"]): { key: string; record: ApiKey } {
    const org = this.db.prepare("SELECT id FROM orgs WHERE id = ?").get(orgId);
    if (!org) throw new Error(`Unknown org: ${orgId}`);
    const id = `key_${randomBytes(8).toString("hex")}`;
    const secret = randomBytes(24).toString("base64url");
    const fullKey = `bk_${id.slice(4, 12)}_${secret}`;
    const prefix = fullKey.slice(0, 11);
    const hashed = sha256(fullKey);
    const createdAt = Date.now();
    this.db
      .prepare(
        "INSERT INTO api_keys (id, org_id, prefix, hashed, scope, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(id, orgId, prefix, hashed, scope, createdAt);
    return { key: fullKey, record: { id, orgId, prefix, hashed, scope, createdAt } };
  }

  resolveKey(rawKey: string): ApiKey | null {
    const hashed = sha256(rawKey);
    const row = this.db
      .prepare(
        "SELECT id, org_id as orgId, prefix, hashed, scope, created_at as createdAt FROM api_keys WHERE hashed = ?",
      )
      .get(hashed) as ApiKey | undefined;
    return row ?? null;
  }

  getBeacon(orgId: string): Beacon {
    const cached = this.cache.get(orgId);
    if (cached) return cached;
    const path = join(this.opts.orgDataDir, `${orgId}.db`);
    const beacon = createBeacon({
      llm: anthropic({ model: this.opts.model }),
      embeddings: anthropicEmbeddings({ dimensions: this.opts.embeddingDimensions }),
      store: sqliteStore({ path, dimensions: this.opts.embeddingDimensions }),
    });
    this.cache.set(orgId, beacon);
    return beacon;
  }

  async closeAll() {
    for (const [, beacon] of this.cache) await beacon.close();
    this.cache.clear();
    this.db.close();
  }
}

function sha256(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}
