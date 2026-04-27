#!/usr/bin/env node
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { formatReport, loadEvalSet, runEval } from "./index.js";
import type { Beacon } from "@beacon/sdk";

async function main() {
  const [, , beaconModulePath, evalSetPath] = process.argv;
  if (!beaconModulePath || !evalSetPath) {
    console.error(
      "Usage: beacon-eval <path-to-module-exporting-default-Beacon> <eval-set.yaml|.json>",
    );
    process.exit(1);
  }
  const mod = await import(pathToFileURL(resolve(beaconModulePath)).href);
  const beacon: Beacon = mod.default ?? mod.beacon;
  if (!beacon || typeof beacon.ask !== "function") {
    throw new Error(`${beaconModulePath} must export a Beacon as default or as 'beacon'`);
  }
  const set = await loadEvalSet(resolve(evalSetPath));
  const report = await runEval(beacon, set);
  console.log(formatReport(report));
  await beacon.close();
  process.exit(report.failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
