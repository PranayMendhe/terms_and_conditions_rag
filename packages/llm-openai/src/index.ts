import OpenAI from "openai";
import type { CompletionRequest, EmbeddingProvider, LLMProvider } from "@beacon/sdk";

export interface OpenAIOptions {
  apiKey?: string;
  model?: string;
  baseURL?: string;
  maxTokens?: number;
  organization?: string;
}

const DEFAULT_MODEL = "gpt-4o-mini";

export function openai(opts: OpenAIOptions = {}): LLMProvider {
  const client = new OpenAI({
    apiKey: opts.apiKey ?? process.env.OPENAI_API_KEY,
    ...(opts.baseURL ? { baseURL: opts.baseURL } : {}),
    ...(opts.organization ? { organization: opts.organization } : {}),
  });
  const model = opts.model ?? DEFAULT_MODEL;

  function buildParams(req: CompletionRequest) {
    return {
      model,
      messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
      ...(req.maxTokens ?? opts.maxTokens
        ? { max_tokens: req.maxTokens ?? opts.maxTokens }
        : {}),
      ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
    } as const;
  }

  return {
    name: "openai",
    async complete(req) {
      const res = await client.chat.completions.create({ ...buildParams(req), stream: false });
      const text = res.choices[0]?.message?.content ?? "";
      return {
        text,
        ...(res.usage?.prompt_tokens !== undefined ? { inputTokens: res.usage.prompt_tokens } : {}),
        ...(res.usage?.completion_tokens !== undefined
          ? { outputTokens: res.usage.completion_tokens }
          : {}),
      };
    },
    async *stream(req) {
      const stream = await client.chat.completions.create({ ...buildParams(req), stream: true });
      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content;
        if (delta) yield delta;
      }
    },
  };
}

export interface OpenAIEmbeddingsOptions {
  apiKey?: string;
  model?: string;
  baseURL?: string;
  dimensions?: number;
}

const DEFAULT_EMBED_MODEL = "text-embedding-3-small";

export function openaiEmbeddings(opts: OpenAIEmbeddingsOptions = {}): EmbeddingProvider {
  const client = new OpenAI({
    apiKey: opts.apiKey ?? process.env.OPENAI_API_KEY,
    ...(opts.baseURL ? { baseURL: opts.baseURL } : {}),
  });
  const model = opts.model ?? DEFAULT_EMBED_MODEL;
  const dimensions = opts.dimensions ?? (model === "text-embedding-3-large" ? 3072 : 1536);

  return {
    name: "openai",
    dimensions,
    async embed(texts) {
      const res = await client.embeddings.create({
        model,
        input: texts,
        ...(opts.dimensions ? { dimensions: opts.dimensions } : {}),
      });
      return res.data.map((d) => d.embedding);
    },
  };
}
