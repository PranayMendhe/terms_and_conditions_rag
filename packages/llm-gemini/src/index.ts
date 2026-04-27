import { GoogleGenAI } from "@google/genai";
import type { CompletionRequest, EmbeddingProvider, LLMProvider } from "@beacon/sdk";

export interface GeminiOptions {
  apiKey?: string;
  model?: string;
  vertexai?: boolean;
  project?: string;
  location?: string;
}

const DEFAULT_MODEL = "gemini-2.0-flash";

function buildClient(opts: GeminiOptions): GoogleGenAI {
  if (opts.vertexai || opts.project) {
    return new GoogleGenAI({
      vertexai: true,
      project: opts.project ?? process.env.GOOGLE_CLOUD_PROJECT ?? "",
      location: opts.location ?? process.env.GOOGLE_CLOUD_LOCATION ?? "us-central1",
    });
  }
  return new GoogleGenAI({
    apiKey: opts.apiKey ?? process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY ?? "",
  });
}

export function gemini(opts: GeminiOptions = {}): LLMProvider {
  const client = buildClient(opts);
  const model = opts.model ?? DEFAULT_MODEL;

  function buildRequest(req: CompletionRequest) {
    const systemText = req.messages
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n\n");
    const contents = req.messages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));
    return {
      model,
      contents,
      config: {
        ...(systemText ? { systemInstruction: systemText } : {}),
        ...(req.maxTokens ? { maxOutputTokens: req.maxTokens } : {}),
        ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
      },
    };
  }

  return {
    name: "gemini",
    async complete(req) {
      const res = await client.models.generateContent(buildRequest(req));
      return {
        text: res.text ?? "",
        ...(res.usageMetadata?.promptTokenCount !== undefined
          ? { inputTokens: res.usageMetadata.promptTokenCount }
          : {}),
        ...(res.usageMetadata?.candidatesTokenCount !== undefined
          ? { outputTokens: res.usageMetadata.candidatesTokenCount }
          : {}),
      };
    },
    async *stream(req) {
      const stream = await client.models.generateContentStream(buildRequest(req));
      for await (const chunk of stream) {
        if (chunk.text) yield chunk.text;
      }
    },
  };
}

export interface GeminiEmbeddingsOptions extends GeminiOptions {
  dimensions?: number;
}

const DEFAULT_EMBED_MODEL = "text-embedding-004";

export function geminiEmbeddings(opts: GeminiEmbeddingsOptions = {}): EmbeddingProvider {
  const client = buildClient(opts);
  const model = opts.model ?? DEFAULT_EMBED_MODEL;
  const dimensions = opts.dimensions ?? 768;

  return {
    name: "gemini",
    dimensions,
    async embed(texts) {
      const res = await client.models.embedContent({
        model,
        contents: texts.map((t) => ({ parts: [{ text: t }] })),
      });
      return (res.embeddings ?? []).map((e) => e.values ?? []);
    },
  };
}
