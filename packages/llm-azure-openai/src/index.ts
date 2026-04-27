import { AzureOpenAI } from "openai";
import type { CompletionRequest, EmbeddingProvider, LLMProvider } from "@beacon/sdk";

export interface AzureOpenAIOptions {
  apiKey?: string;
  endpoint?: string;
  deployment: string;
  apiVersion?: string;
  maxTokens?: number;
}

const DEFAULT_API_VERSION = "2024-10-21";

function buildClient(opts: { apiKey?: string; endpoint?: string; apiVersion?: string }): AzureOpenAI {
  const apiKey = opts.apiKey ?? process.env.AZURE_OPENAI_API_KEY;
  const endpoint = opts.endpoint ?? process.env.AZURE_OPENAI_ENDPOINT;
  const apiVersion = opts.apiVersion ?? process.env.AZURE_OPENAI_API_VERSION ?? DEFAULT_API_VERSION;
  if (!apiKey) throw new Error("AZURE_OPENAI_API_KEY is required");
  if (!endpoint) throw new Error("AZURE_OPENAI_ENDPOINT is required");
  return new AzureOpenAI({ apiKey, endpoint, apiVersion });
}

export function azureOpenai(opts: AzureOpenAIOptions): LLMProvider {
  const client = buildClient(opts);

  function buildParams(req: CompletionRequest) {
    return {
      model: opts.deployment,
      messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
      ...(req.maxTokens ?? opts.maxTokens
        ? { max_tokens: req.maxTokens ?? opts.maxTokens }
        : {}),
      ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
    } as const;
  }

  return {
    name: "azure-openai",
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

export interface AzureOpenAIEmbeddingsOptions {
  apiKey?: string;
  endpoint?: string;
  deployment: string;
  apiVersion?: string;
  dimensions?: number;
}

export function azureOpenaiEmbeddings(opts: AzureOpenAIEmbeddingsOptions): EmbeddingProvider {
  const client = buildClient(opts);
  const dimensions = opts.dimensions ?? 1536;

  return {
    name: "azure-openai",
    dimensions,
    async embed(texts) {
      const res = await client.embeddings.create({
        model: opts.deployment,
        input: texts,
        ...(opts.dimensions ? { dimensions: opts.dimensions } : {}),
      });
      return res.data.map((d) => d.embedding);
    },
  };
}
