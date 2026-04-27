import { useEffect, useRef } from "react";
import "./web-component.js";

export interface BeaconChatProps {
  endpoint: string;
  apiKey?: string;
  title?: string;
  open?: boolean;
}

export function BeaconChat({ endpoint, apiKey, title, open }: BeaconChatProps) {
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.setAttribute("endpoint", endpoint);
    if (apiKey) el.setAttribute("api-key", apiKey);
    else el.removeAttribute("api-key");
    if (title) el.setAttribute("title", title);
    if (open) el.setAttribute("open", "");
    else el.removeAttribute("open");
  }, [endpoint, apiKey, title, open]);
  // @ts-expect-error custom element
  return <beacon-chat ref={ref} />;
}
