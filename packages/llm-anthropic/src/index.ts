import Anthropic from "@anthropic-ai/sdk";
import type {
  CompletionRequest,
  EmbeddingProvider,
  LLMProvider,
} from "@beacon/sdk";

export interface AnthropicOptions {
  apiKey?: string;
  model?: string;
  maxTokens?: number;
  baseURL?: string;
}

const DEFAULT_MODEL = "claude-opus-4-7";
const DEFAULT_MAX_TOKENS = 1024;

export function anthropic(opts: AnthropicOptions = {}): LLMProvider {
  const client = new Anthropic({
    apiKey: opts.apiKey ?? process.env.ANTHROPIC_API_KEY,
    ...(opts.baseURL ? { baseURL: opts.baseURL } : {}),
  });
  const model = opts.model ?? DEFAULT_MODEL;
  const defaultMax = opts.maxTokens ?? DEFAULT_MAX_TOKENS;

  function buildParams(req: CompletionRequest) {
    const systemMessages = req.messages.filter((m) => m.role === "system");
    const conversation = req.messages.filter((m) => m.role !== "system");

    const system = req.cacheableSystemPrompt && systemMessages.length > 0
      ? systemMessages.map((m, i) => ({
          type: "text" as const,
          text: m.content,
          ...(i === systemMessages.length - 1
            ? { cache_control: { type: "ephemeral" as const } }
            : {}),
        }))
      : systemMessages.map((m) => m.content).join("\n\n");

    return {
      model,
      max_tokens: req.maxTokens ?? defaultMax,
      ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
      system,
      messages: conversation.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
    };
  }

  return {
    name: "anthropic",
    async complete(req) {
      const res = await client.messages.create(buildParams(req));
      const text = res.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("");
      return {
        text,
        inputTokens: res.usage.input_tokens,
        outputTokens: res.usage.output_tokens,
      };
    },
    async *stream(req) {
      const stream = await client.messages.stream(buildParams(req));
      for await (const event of stream) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
          yield event.delta.text;
        }
      }
    },
  };
}

export interface VoyageEmbeddingsOptions {
  apiKey?: string;
  model?: string;
  dimensions?: number;
}

const DEFAULT_VOYAGE_MODEL = "voyage-3";
const DEFAULT_VOYAGE_DIMS = 1024;

export function anthropicEmbeddings(opts: VoyageEmbeddingsOptions = {}): EmbeddingProvider {
  const apiKey = opts.apiKey ?? process.env.VOYAGE_API_KEY ?? process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error(
      "anthropicEmbeddings requires VOYAGE_API_KEY (Voyage powers Anthropic's recommended embeddings).",
    );
  }
  const model = opts.model ?? DEFAULT_VOYAGE_MODEL;
  const dimensions = opts.dimensions ?? DEFAULT_VOYAGE_DIMS;

  return {
    name: "voyage",
    dimensions,
    async embed(texts) {
      const res = await fetch("https://api.voyageai.com/v1/embeddings", {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ input: texts, model }),
      });
      if (!res.ok) {
        throw new Error(`Voyage embeddings failed: ${res.status} ${await res.text()}`);
      }
      const json = (await res.json()) as { data: { embedding: number[] }[] };
      return json.data.map((d) => d.embedding);
    },
  };
}
