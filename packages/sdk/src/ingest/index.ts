import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { load as loadHtml } from "cheerio";
import type { Document, IngestOptions } from "../types.js";
import { hashId } from "../util/id.js";
import type { Loader } from "../providers.js";

export const fileLoader: Loader = {
  canHandle: (s) => !s.startsWith("http://") && !s.startsWith("https://"),
  async load(source) {
    const ext = extname(source).toLowerCase();
    const buf = await readFile(source);
    if (ext === ".pdf") {
      const pdfParseModule = await import("pdf-parse" as string).catch(() => {
        throw new Error("pdf-parse is required to ingest PDFs. Install it: npm install pdf-parse");
      });
      const pdfParse = (pdfParseModule as { default: (b: Buffer) => Promise<{ text: string }> }).default;
      const parsed = await pdfParse(buf);
      return [{ source, text: parsed.text }];
    }
    if (ext === ".html" || ext === ".htm") {
      return [{ source, text: htmlToText(buf.toString("utf8")) }];
    }
    return [{ source, text: buf.toString("utf8") }];
  },
};

export const urlLoader: Loader = {
  canHandle: (s) => s.startsWith("http://") || s.startsWith("https://"),
  async load(source) {
    const res = await fetch(source);
    if (!res.ok) throw new Error(`Failed to fetch ${source}: ${res.status}`);
    const contentType = res.headers.get("content-type") ?? "";
    const body = await res.text();
    const text = contentType.includes("html") ? htmlToText(body) : body;
    return [{ source, text }];
  },
};

const DEFAULT_LOADERS = [urlLoader, fileLoader];

export async function loadSources(opts: IngestOptions): Promise<Document[]> {
  const docs: Document[] = [];
  for (const src of opts.sources) {
    if (typeof src === "object") {
      docs.push(toDocument(src.source, src.text, opts.metadata));
      continue;
    }
    const loader = DEFAULT_LOADERS.find((l) => l.canHandle(src));
    if (!loader) throw new Error(`No loader available for source: ${src}`);
    const loaded = await loader.load(src);
    for (const item of loaded) docs.push(toDocument(item.source, item.text, opts.metadata));
  }
  return docs;
}

function toDocument(source: string, text: string, metadata?: Record<string, unknown>): Document {
  return {
    id: hashId(source, String(text.length)),
    source,
    text,
    ...(metadata ? { metadata } : {}),
  };
}

function htmlToText(html: string): string {
  const $ = loadHtml(html);
  $("script, style, noscript, nav, footer, header").remove();
  return $("body").text().replace(/\s+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
