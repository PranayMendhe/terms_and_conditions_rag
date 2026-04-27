import { createBeacon, type Beacon } from "@beacon/sdk";
import { sqliteStore } from "@beacon/store-sqlite";
import { anthropic, anthropicEmbeddings } from "@beacon/llm-anthropic";

const DB_PATH = process.env.BEACON_DB ?? "./beacon.db";
const MODEL = process.env.BEACON_MODEL ?? "claude-opus-4-7";
const DIMENSIONS = Number(process.env.BEACON_EMBED_DIMS ?? 1024);

let instance: Beacon | undefined;

export function getBeacon(): Beacon {
  if (instance) return instance;
  instance = createBeacon({
    llm: anthropic({ model: MODEL }),
    embeddings: anthropicEmbeddings({ dimensions: DIMENSIONS }),
    store: sqliteStore({ path: DB_PATH, dimensions: DIMENSIONS }),
  });
  return instance;
}
