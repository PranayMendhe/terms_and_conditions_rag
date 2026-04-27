import type { CompletionRequest, EmbeddingProvider, LLMProvider } from "@beacon/sdk";

export interface OllamaOptions {
  host?: string;
  model?: string;
  keepAlive?: string;
}

const DEFAULT_HOST = "http://localhost:11434";
const DEFAULT_MODEL = "llama3.1:8b";

interface ChatBody {
  model: string;
  messages: { role: string; content: string }[];
  stream: boolean;
  keep_alive?: string;
  options?: { temperature?: number; num_predict?: number };
}

export function ollama(opts: OllamaOptions = {}): LLMProvider {
  const host = (opts.host ?? process.env.OLLAMA_HOST ?? DEFAULT_HOST).replace(/\/$/, "");
  const model = opts.model ?? DEFAULT_MODEL;

  function buildBody(req: CompletionRequest, stream: boolean): ChatBody {
    const body: ChatBody = {
      model,
      messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
      stream,
    };
    if (opts.keepAlive) body.keep_alive = opts.keepAlive;
    const options: { temperature?: number; num_predict?: number } = {};
    if (req.temperature !== undefined) options.temperature = req.temperature;
    if (req.maxTokens !== undefined) options.num_predict = req.maxTokens;
    if (Object.keys(options).length > 0) body.options = options;
    return body;
  }

  return {
    name: "ollama",
    async complete(req) {
      const res = await fetch(`${host}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(buildBody(req, false)),
      });
      if (!res.ok) throw new Error(`Ollama chat failed: ${res.status} ${await res.text()}`);
      const json = (await res.json()) as {
        message: { content: string };
        prompt_eval_count?: number;
        eval_count?: number;
      };
      return {
        text: json.message.content,
        ...(json.prompt_eval_count !== undefined ? { inputTokens: json.prompt_eval_count } : {}),
        ...(json.eval_count !== undefined ? { outputTokens: json.eval_count } : {}),
      };
    },
    async *stream(req) {
      const res = await fetch(`${host}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(buildBody(req, true)),
      });
      if (!res.ok || !res.body) throw new Error(`Ollama chat failed: ${res.status}`);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const parsed = JSON.parse(line) as { message?: { content?: string }; done?: boolean };
          const piece = parsed.message?.content;
          if (piece) yield piece;
        }
      }
    },
  };
}

export interface OllamaEmbeddingsOptions {
  host?: string;
  model?: string;
  dimensions?: number;
}

const DEFAULT_EMBED_MODEL = "nomic-embed-text";
const KNOWN_DIMS: Record<string, number> = {
  "nomic-embed-text": 768,
  "mxbai-embed-large": 1024,
  "all-minilm": 384,
};

export function ollamaEmbeddings(opts: OllamaEmbeddingsOptions = {}): EmbeddingProvider {
  const host = (opts.host ?? process.env.OLLAMA_HOST ?? DEFAULT_HOST).replace(/\/$/, "");
  const model = opts.model ?? DEFAULT_EMBED_MODEL;
  const dimensions = opts.dimensions ?? KNOWN_DIMS[model] ?? 768;

  return {
    name: "ollama",
    dimensions,
    async embed(texts) {
      const res = await fetch(`${host}/api/embed`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model, input: texts }),
      });
      if (!res.ok) throw new Error(`Ollama embed failed: ${res.status} ${await res.text()}`);
      const json = (await res.json()) as { embeddings: number[][] };
      return json.embeddings;
    },
  };
}
