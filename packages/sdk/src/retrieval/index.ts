import type { ScoredChunk } from "../types.js";

export function mmr(chunks: ScoredChunk[], k: number, lambda = 0.7): ScoredChunk[] {
  if (chunks.length <= k) return chunks;
  const selected: ScoredChunk[] = [];
  const remaining = [...chunks];
  while (selected.length < k && remaining.length > 0) {
    let bestIdx = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i]!;
      const sim = cand.score;
      const diversity = selected.length === 0
        ? 0
        : Math.max(...selected.map((s) => textOverlap(cand.text, s.text)));
      const score = lambda * sim - (1 - lambda) * diversity;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    selected.push(remaining.splice(bestIdx, 1)[0]!);
  }
  return selected;
}

function textOverlap(a: string, b: string): number {
  const tokensA = new Set(tokens(a));
  const tokensB = new Set(tokens(b));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let inter = 0;
  for (const t of tokensA) if (tokensB.has(t)) inter++;
  return inter / Math.min(tokensA.size, tokensB.size);
}

function tokens(s: string): string[] {
  return s.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
}
