# @beacon/llm-azure-openai

Azure OpenAI provider for Beacon. The `deployment` name is required (Azure routes by deployment, not model).

```ts
import { azureOpenai, azureOpenaiEmbeddings } from "@beacon/llm-azure-openai";
const llm = azureOpenai({ deployment: "gpt-4o-mini" });
const embeddings = azureOpenaiEmbeddings({ deployment: "text-embedding-3-small" });
```

Reads `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_API_VERSION`.
