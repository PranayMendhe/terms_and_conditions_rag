import OpenAI from "openai";
import type { CompletionRequest, EmbeddingProvider, LLMProvider } from "@beacon/sdk";

export interface OpenAICompatOptions {
  apiKey: string;
  baseURL: string;
  model: string;
  name?: string;
  maxTokens?: number;
}

export function openaiCompat(opts: OpenAICompatOptions): LLMProvider {
  const client = new OpenAI({ apiKey: opts.apiKey, baseURL: opts.baseURL });

  function buildParams(req: CompletionRequest) {
    return {
      model: opts.model,
      messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
      ...(req.maxTokens ?? opts.maxTokens
        ? { max_tokens: req.maxTokens ?? opts.maxTokens }
        : {}),
      ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
    } as const;
  }

  return {
    name: opts.name ?? "openai-compat",
    async complete(req) {
      const res = await client.chat.completions.create({ ...buildParams(req), stream: false });
      return { text: res.choices[0]?.message?.content ?? "" };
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

export interface OpenAICompatEmbeddingsOptions {
  apiKey: string;
  baseURL: string;
  model: string;
  dimensions: number;
  name?: string;
}

export function openaiCompatEmbeddings(opts: OpenAICompatEmbeddingsOptions): EmbeddingProvider {
  const client = new OpenAI({ apiKey: opts.apiKey, baseURL: opts.baseURL });
  return {
    name: opts.name ?? "openai-compat",
    dimensions: opts.dimensions,
    async embed(texts) {
      const res = await client.embeddings.create({ model: opts.model, input: texts });
      return res.data.map((d) => d.embedding);
    },
  };
}

export function groq(opts: { apiKey?: string; model?: string; maxTokens?: number } = {}): LLMProvider {
  return openaiCompat({
    apiKey: opts.apiKey ?? process.env.GROQ_API_KEY ?? "",
    baseURL: "https://api.groq.com/openai/v1",
    model: opts.model ?? "llama-3.3-70b-versatile",
    name: "groq",
    ...(opts.maxTokens !== undefined ? { maxTokens: opts.maxTokens } : {}),
  });
}

export function together(opts: { apiKey?: string; model?: string; maxTokens?: number } = {}): LLMProvider {
  return openaiCompat({
    apiKey: opts.apiKey ?? process.env.TOGETHER_API_KEY ?? "",
    baseURL: "https://api.together.xyz/v1",
    model: opts.model ?? "meta-llama/Llama-3.3-70B-Instruct-Turbo",
    name: "together",
    ...(opts.maxTokens !== undefined ? { maxTokens: opts.maxTokens } : {}),
  });
}

export function fireworks(opts: { apiKey?: string; model?: string; maxTokens?: number } = {}): LLMProvider {
  return openaiCompat({
    apiKey: opts.apiKey ?? process.env.FIREWORKS_API_KEY ?? "",
    baseURL: "https://api.fireworks.ai/inference/v1",
    model: opts.model ?? "accounts/fireworks/models/llama-v3p3-70b-instruct",
    name: "fireworks",
    ...(opts.maxTokens !== undefined ? { maxTokens: opts.maxTokens } : {}),
  });
}
