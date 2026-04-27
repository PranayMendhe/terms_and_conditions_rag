# @beacon/llm-openai-compat

Generic OpenAI-compatible provider for Beacon. Use it with Groq, Together, Fireworks, vLLM, LM Studio, or anything that exposes the OpenAI Chat Completions API. Convenience wrappers ship for the common ones.

```ts
import { groq, together, fireworks, openaiCompat } from "@beacon/llm-openai-compat";

const llm = groq({ model: "llama-3.3-70b-versatile" });

// Anything else:
const llm2 = openaiCompat({
  apiKey: process.env.MY_API_KEY!,
  baseURL: "https://my-host/v1",
  model: "my-model",
});
```
