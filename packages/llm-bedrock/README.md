# @beacon/llm-bedrock

AWS Bedrock provider for Beacon. Uses the Converse API for chat (Anthropic Claude by default) and Titan Embeddings v2 for embeddings.

```ts
import { bedrock, titanEmbeddings } from "@beacon/llm-bedrock";
const llm = bedrock({ region: "us-east-1" });
const embeddings = titanEmbeddings();
```

Uses the standard AWS credential chain.
