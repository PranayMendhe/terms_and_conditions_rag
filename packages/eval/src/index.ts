import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { parse as parseYaml } from "yaml";
import type { Beacon } from "@beacon/sdk";

export interface EvalCase {
  question: string;
  expectAnswerContains?: string[];
  expectCitedSources?: string[];
  expectRefusal?: boolean;
}

export interface EvalSet {
  name?: string;
  cases: EvalCase[];
}

export interface CaseResult {
  case: EvalCase;
  passed: boolean;
  failures: string[];
  answer: string;
  refused: boolean;
  citedSources: string[];
  latencyMs: number;
}

export interface EvalReport {
  total: number;
  passed: number;
  failed: number;
  passRate: number;
  results: CaseResult[];
}

export async function loadEvalSet(path: string): Promise<EvalSet> {
  const text = await readFile(path, "utf8");
  const ext = extname(path).toLowerCase();
  const data = ext === ".yaml" || ext === ".yml" ? parseYaml(text) : JSON.parse(text);
  if (!Array.isArray(data?.cases)) {
    throw new Error(`Eval set ${path} must have a 'cases' array`);
  }
  return data as EvalSet;
}

export async function runEval(beacon: Beacon, set: EvalSet): Promise<EvalReport> {
  const results: CaseResult[] = [];
  for (const c of set.cases) {
    const t0 = Date.now();
    const ans = await beacon.ask(c.question);
    const latency = Date.now() - t0;
    const failures: string[] = [];
    const cited = ans.citations.map((x) => x.source);

    if (c.expectRefusal !== undefined && ans.refused !== c.expectRefusal) {
      failures.push(`expected refused=${c.expectRefusal}, got refused=${ans.refused}`);
    }
    for (const phrase of c.expectAnswerContains ?? []) {
      if (!ans.text.toLowerCase().includes(phrase.toLowerCase())) {
        failures.push(`answer missing phrase: "${phrase}"`);
      }
    }
    for (const src of c.expectCitedSources ?? []) {
      if (!cited.some((s) => s.includes(src))) {
        failures.push(`expected citation matching "${src}", got [${cited.join(", ")}]`);
      }
    }

    results.push({
      case: c,
      passed: failures.length === 0,
      failures,
      answer: ans.text,
      refused: ans.refused,
      citedSources: cited,
      latencyMs: latency,
    });
  }
  const passed = results.filter((r) => r.passed).length;
  return {
    total: results.length,
    passed,
    failed: results.length - passed,
    passRate: results.length === 0 ? 1 : passed / results.length,
    results,
  };
}

export function formatReport(report: EvalReport): string {
  const lines: string[] = [];
  lines.push(`Eval results: ${report.passed}/${report.total} passed (${(report.passRate * 100).toFixed(1)}%)`);
  for (const r of report.results) {
    const tag = r.passed ? "PASS" : "FAIL";
    lines.push(`  [${tag}] (${r.latencyMs}ms) ${r.case.question}`);
    for (const f of r.failures) lines.push(`        - ${f}`);
  }
  return lines.join("\n");
}
