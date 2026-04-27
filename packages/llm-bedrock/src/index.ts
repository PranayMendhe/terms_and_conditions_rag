import {
  BedrockRuntimeClient,
  ConverseCommand,
  ConverseStreamCommand,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import type { CompletionRequest, EmbeddingProvider, LLMProvider } from "@beacon/sdk";

export interface BedrockOptions {
  region?: string;
  modelId?: string;
  maxTokens?: number;
}

const DEFAULT_MODEL = "anthropic.claude-3-5-sonnet-20241022-v2:0";

export function bedrock(opts: BedrockOptions = {}): LLMProvider {
  const client = new BedrockRuntimeClient({
    region: opts.region ?? process.env.AWS_REGION ?? "us-east-1",
  });
  const modelId = opts.modelId ?? DEFAULT_MODEL;
  const defaultMax = opts.maxTokens ?? 1024;

  function buildInput(req: CompletionRequest) {
    const system = req.messages
      .filter((m) => m.role === "system")
      .map((m) => ({ text: m.content }));
    const messages = req.messages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role as "user" | "assistant",
        content: [{ text: m.content }],
      }));
    return {
      modelId,
      system: system.length > 0 ? system : undefined,
      messages,
      inferenceConfig: {
        maxTokens: req.maxTokens ?? defaultMax,
        ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
      },
    };
  }

  return {
    name: "bedrock",
    async complete(req) {
      const res = await client.send(new ConverseCommand(buildInput(req)));
      const text =
        res.output?.message?.content?.map((c) => c.text ?? "").join("") ?? "";
      return {
        text,
        ...(res.usage?.inputTokens !== undefined ? { inputTokens: res.usage.inputTokens } : {}),
        ...(res.usage?.outputTokens !== undefined ? { outputTokens: res.usage.outputTokens } : {}),
      };
    },
    async *stream(req) {
      const res = await client.send(new ConverseStreamCommand(buildInput(req)));
      if (!res.stream) return;
      for await (const event of res.stream) {
        const delta = event.contentBlockDelta?.delta?.text;
        if (delta) yield delta;
      }
    },
  };
}

export interface TitanEmbeddingsOptions {
  region?: string;
  modelId?: string;
  dimensions?: number;
}

const DEFAULT_EMBED_MODEL = "amazon.titan-embed-text-v2:0";

export function titanEmbeddings(opts: TitanEmbeddingsOptions = {}): EmbeddingProvider {
  const client = new BedrockRuntimeClient({
    region: opts.region ?? process.env.AWS_REGION ?? "us-east-1",
  });
  const modelId = opts.modelId ?? DEFAULT_EMBED_MODEL;
  const dimensions = opts.dimensions ?? 1024;

  return {
    name: "bedrock-titan",
    dimensions,
    async embed(texts) {
      const out: number[][] = [];
      for (const text of texts) {
        const res = await client.send(
          new InvokeModelCommand({
            modelId,
            contentType: "application/json",
            accept: "application/json",
            body: JSON.stringify({ inputText: text, dimensions }),
          }),
        );
        const json = JSON.parse(new TextDecoder().decode(res.body)) as { embedding: number[] };
        out.push(json.embedding);
      }
      return out;
    },
  };
}
