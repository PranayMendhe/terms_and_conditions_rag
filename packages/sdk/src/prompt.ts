import type { ScoredChunk } from "./types.js";

export const DEFAULT_SYSTEM_PROMPT = `You answer questions about an organisation's policies, terms, and conditions.

Rules — follow them strictly:
1. Use ONLY the numbered context passages below. Do not rely on outside knowledge.
2. After each factual statement, cite the passage(s) you used like [1] or [1,3].
3. If the passages do not contain the answer, reply exactly: "I don't have that information in the policy documents." and stop.
4. Be concise. Quote exact figures, dates, and durations from the passages.
5. Never invent a clause, refund window, contact email, or fee.`;

export function buildUserPrompt(question: string, chunks: ScoredChunk[]): string {
  const ctx = chunks
    .map((c, i) => `[${i + 1}] (source: ${c.source})\n${c.text.trim()}`)
    .join("\n\n---\n\n");
  return `Context passages:\n\n${ctx}\n\n---\n\nQuestion: ${question}\n\nAnswer:`;
}

const CITE_RE = /\[(\d+(?:\s*,\s*\d+)*)\]/g;

export function extractCitedIndices(text: string): number[] {
  const out = new Set<number>();
  for (const match of text.matchAll(CITE_RE)) {
    const group = match[1];
    if (!group) continue;
    for (const part of group.split(",")) {
      const n = Number.parseInt(part.trim(), 10);
      if (!Number.isNaN(n)) out.add(n);
    }
  }
  return [...out].sort((a, b) => a - b);
}
