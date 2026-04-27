import type { Chunk, Document } from "../types.js";
import { hashId } from "../util/id.js";

export interface ChunkerOptions {
  maxChars?: number;
  overlap?: number;
}

const DEFAULT_MAX = 1200;
const DEFAULT_OVERLAP = 150;

const SEPARATORS = ["\n## ", "\n### ", "\n\n", "\n", ". ", " "];

export function chunkDocument(doc: Document, opts: ChunkerOptions = {}): Chunk[] {
  const maxChars = opts.maxChars ?? DEFAULT_MAX;
  const overlap = opts.overlap ?? DEFAULT_OVERLAP;
  const pieces = splitRecursive(doc.text, maxChars, SEPARATORS);
  const chunks: Chunk[] = [];
  let ordinal = 0;
  let prev = "";
  for (const piece of pieces) {
    const text = (prev ? prev.slice(-overlap) + piece : piece).trim();
    if (!text) continue;
    chunks.push({
      id: hashId(doc.id, String(ordinal), text.slice(0, 64)),
      documentId: doc.id,
      source: doc.source,
      text,
      ordinal,
      ...(doc.metadata ? { metadata: doc.metadata } : {}),
    });
    prev = piece;
    ordinal++;
  }
  return chunks;
}

function splitRecursive(text: string, maxChars: number, seps: string[]): string[] {
  if (text.length <= maxChars) return [text];
  const [sep, ...rest] = seps;
  if (sep === undefined) return hardSplit(text, maxChars);
  const parts = text.split(sep);
  const out: string[] = [];
  let buf = "";
  for (const part of parts) {
    const candidate = buf ? buf + sep + part : part;
    if (candidate.length <= maxChars) {
      buf = candidate;
    } else {
      if (buf) out.push(buf);
      if (part.length > maxChars) {
        out.push(...splitRecursive(part, maxChars, rest));
        buf = "";
      } else {
        buf = part;
      }
    }
  }
  if (buf) out.push(buf);
  return out;
}

function hardSplit(text: string, maxChars: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i += maxChars) {
    out.push(text.slice(i, i + maxChars));
  }
  return out;
}
