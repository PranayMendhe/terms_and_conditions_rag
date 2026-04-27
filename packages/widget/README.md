# @beacon/widget

Drop-in chat widget for any site. Talks to a Beacon backend over REST + SSE. Ships as a standalone Web Component plus a thin React wrapper.

## Plain HTML / any framework

```html
<script type="module" src="/node_modules/@beacon/widget/dist/index.js"></script>
<beacon-chat endpoint="https://api.example.com/beacon" title="Help"></beacon-chat>
```

## React

```tsx
import { BeaconChat } from "@beacon/widget/react";
<BeaconChat endpoint="https://api.example.com/beacon" title="Help" />
```

The widget calls `POST /ask/stream` (Server-Sent Events) for streaming, then `POST /ask` to fetch the final answer with citations.
