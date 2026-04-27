import { getBeacon } from "./beacon-instance.js";

async function main() {
  const sources = process.argv.slice(2);
  if (sources.length === 0) {
    console.error("Usage: pnpm --filter @beacon/example-server ingest <file-or-url> [...more]");
    process.exit(1);
  }
  const beacon = getBeacon();
  console.log(`Ingesting ${sources.length} source(s)...`);
  const result = await beacon.ingest({ sources });
  console.log(`Done. ${result.documents} documents, ${result.chunks} chunks indexed.`);
  await beacon.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
