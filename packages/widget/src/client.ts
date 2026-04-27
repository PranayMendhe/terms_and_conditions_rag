export interface BeaconClientOptions {
  endpoint: string;
  apiKey?: string;
  fetchImpl?: typeof fetch;
}

export interface Citation {
  source: string;
  snippet: string;
  score: number;
}

export interface AskResult {
  text: string;
  citations: Citation[];
  refused: boolean;
}

export class BeaconClient {
  private readonly endpoint: string;
  private readonly headers: Record<string, string>;
  private readonly fetchImpl: typeof fetch;

  constructor(opts: BeaconClientOptions) {
    this.endpoint = opts.endpoint.replace(/\/$/, "");
    this.headers = {
      "content-type": "application/json",
      ...(opts.apiKey ? { authorization: `Bearer ${opts.apiKey}` } : {}),
    };
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  async ask(question: string, signal?: AbortSignal): Promise<AskResult> {
    const res = await this.fetchImpl(`${this.endpoint}/ask`, {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify({ question }),
      ...(signal ? { signal } : {}),
    });
    if (!res.ok) throw new Error(`Beacon /ask failed: ${res.status}`);
    return (await res.json()) as AskResult;
  }

  async *stream(question: string, signal?: AbortSignal): AsyncIterable<string> {
    const res = await this.fetchImpl(`${this.endpoint}/ask/stream`, {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify({ question }),
      ...(signal ? { signal } : {}),
    });
    if (!res.ok || !res.body) throw new Error(`Beacon /ask/stream failed: ${res.status}`);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const events = buf.split("\n\n");
      buf = events.pop() ?? "";
      for (const evt of events) {
        const dataLine = evt.split("\n").find((l) => l.startsWith("data: "));
        if (!dataLine) continue;
        const data = dataLine.slice(6).trim();
        if (!data || data === "{}") continue;
        try {
          const parsed = JSON.parse(data) as { token?: string };
          if (parsed.token) yield parsed.token;
        } catch {
          // ignore malformed lines
        }
      }
    }
  }
}
