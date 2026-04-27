import { createBeacon, type EmbeddingProvider, type LLMProvider } from "@beacon/sdk";
import { sqliteStore } from "@beacon/store-sqlite";
import { unlinkSync, existsSync } from "node:fs";

const DB = "./smoke.db";
if (existsSync(DB)) unlinkSync(DB);

function hashEmbedding(text: string, dim: number): number[] {
  const v = new Array<number>(dim).fill(0);
  for (let i = 0; i < text.length; i++) {
    v[i % dim] = (v[i % dim] ?? 0) + text.charCodeAt(i);
  }
  let norm = 0;
  for (const x of v) norm += x * x;
  norm = Math.sqrt(norm) || 1;
  return v.map((x) => x / norm);
}

const stubEmbed: EmbeddingProvider = {
  name: "stub",
  dimensions: 64,
  async embed(texts) {
    return texts.map((t) => hashEmbedding(t, 64));
  },
};

const stubLlm: LLMProvider = {
  name: "stub",
  async complete(req) {
    const last = req.messages.at(-1)?.content ?? "";
    const cite = last.match(/\[1\]/) ? "[1]" : "[1]";
    return { text: `Based on the context, you have 30 days to return an unused item. ${cite}` };
  },
};

const beacon = createBeacon({
  llm: stubLlm,
  embeddings: stubEmbed,
  store: sqliteStore({ path: DB, dimensions: 64 }),
});

const ingestResult = await beacon.ingest({
  sources: ["./policies/refunds.md", "./policies/shipping.md"],
});
console.log("ingest:", ingestResult);

const answer = await beacon.ask("How long do I have to return an item?");
console.log("answer:", JSON.stringify(answer, null, 2));

await beacon.close();
unlinkSync(DB);
console.log("smoke test passed");
