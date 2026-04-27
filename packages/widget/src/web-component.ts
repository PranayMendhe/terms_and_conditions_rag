import { BeaconClient, type Citation } from "./client.js";

interface Message {
  role: "user" | "assistant";
  text: string;
  citations?: Citation[];
}

const STYLE = `
:host { all: initial; font-family: system-ui, -apple-system, sans-serif; }
.beacon-root { position: fixed; bottom: 1rem; right: 1rem; z-index: 99999; }
.beacon-fab { background: #111; color: #fff; border: none; border-radius: 9999px; padding: .8rem 1rem; cursor: pointer; box-shadow: 0 4px 12px rgba(0,0,0,.2); font-size: .9rem; }
.beacon-panel { width: 360px; max-height: 70vh; background: #fff; border: 1px solid #e5e5e5; border-radius: 12px; box-shadow: 0 12px 32px rgba(0,0,0,.18); display: flex; flex-direction: column; overflow: hidden; }
.beacon-header { padding: .75rem 1rem; border-bottom: 1px solid #eee; font-weight: 600; display: flex; justify-content: space-between; align-items: center; }
.beacon-close { background: none; border: none; cursor: pointer; font-size: 1.2rem; color: #888; }
.beacon-msgs { padding: .75rem 1rem; overflow-y: auto; display: flex; flex-direction: column; gap: .75rem; flex: 1; }
.beacon-msg { padding: .6rem .8rem; border-radius: 10px; max-width: 85%; line-height: 1.4; font-size: .9rem; white-space: pre-wrap; }
.beacon-msg.user { background: #f0f0f0; align-self: flex-end; }
.beacon-msg.assistant { background: #fff7e6; border: 1px solid #f3e0b3; align-self: flex-start; }
.beacon-cites { font-size: .75rem; color: #555; margin-top: .4rem; }
.beacon-cites a { color: #444; text-decoration: underline; margin-right: .5rem; }
.beacon-form { padding: .6rem; border-top: 1px solid #eee; display: flex; gap: .4rem; }
.beacon-input { flex: 1; border: 1px solid #ddd; border-radius: 8px; padding: .5rem .7rem; font-size: .9rem; }
.beacon-send { background: #111; color: #fff; border: none; border-radius: 8px; padding: 0 .9rem; cursor: pointer; }
.beacon-send:disabled { opacity: .5; cursor: default; }
`;

export class BeaconWidget extends HTMLElement {
  private root!: ShadowRoot;
  private open = false;
  private busy = false;
  private messages: Message[] = [];
  private client!: BeaconClient;

  static get observedAttributes() {
    return ["endpoint", "api-key", "title", "open"];
  }

  connectedCallback() {
    this.root = this.attachShadow({ mode: "open" });
    const endpoint = this.getAttribute("endpoint");
    if (!endpoint) {
      this.root.innerHTML = "<div>beacon-chat: missing 'endpoint' attribute</div>";
      return;
    }
    const apiKey = this.getAttribute("api-key") ?? undefined;
    this.client = new BeaconClient({ endpoint, ...(apiKey ? { apiKey } : {}) });
    if (this.hasAttribute("open")) this.open = true;
    this.render();
  }

  private render() {
    const title = this.getAttribute("title") ?? "Ask the policy bot";
    const messagesHtml = this.messages
      .map((m) => {
        const cites =
          m.role === "assistant" && m.citations && m.citations.length > 0
            ? `<div class="beacon-cites">${m.citations
                .map((c) => `<a title="${escapeAttr(c.snippet)}">${escapeHtml(c.source)}</a>`)
                .join(" ")}</div>`
            : "";
        return `<div class="beacon-msg ${m.role}">${escapeHtml(m.text)}${cites}</div>`;
      })
      .join("");

    this.root.innerHTML = `
      <style>${STYLE}</style>
      <div class="beacon-root">
        ${
          this.open
            ? `<div class="beacon-panel">
                 <div class="beacon-header">
                   <span>${escapeHtml(title)}</span>
                   <button class="beacon-close" aria-label="close">&times;</button>
                 </div>
                 <div class="beacon-msgs" id="msgs">${messagesHtml || `<div class="beacon-msg assistant">Hi! Ask me anything about our policies.</div>`}</div>
                 <form class="beacon-form" id="form">
                   <input class="beacon-input" id="input" placeholder="Type your question..." ${this.busy ? "disabled" : ""} />
                   <button class="beacon-send" type="submit" ${this.busy ? "disabled" : ""}>Send</button>
                 </form>
               </div>`
            : `<button class="beacon-fab">💬 ${escapeHtml(title)}</button>`
        }
      </div>
    `;

    if (!this.open) {
      this.root.querySelector(".beacon-fab")?.addEventListener("click", () => {
        this.open = true;
        this.render();
      });
      return;
    }
    this.root.querySelector(".beacon-close")?.addEventListener("click", () => {
      this.open = false;
      this.render();
    });
    const form = this.root.querySelector<HTMLFormElement>("#form");
    const input = this.root.querySelector<HTMLInputElement>("#input");
    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!input || this.busy) return;
      const q = input.value.trim();
      if (!q) return;
      input.value = "";
      this.messages.push({ role: "user", text: q });
      this.messages.push({ role: "assistant", text: "" });
      this.busy = true;
      this.render();
      try {
        let acc = "";
        for await (const tok of this.client.stream(q)) {
          acc += tok;
          const last = this.messages[this.messages.length - 1];
          if (last) last.text = acc;
          this.render();
        }
        const result = await this.client.ask(q);
        const last = this.messages[this.messages.length - 1];
        if (last) {
          last.text = result.text;
          if (result.citations.length > 0) last.citations = result.citations;
        }
      } catch (err) {
        const last = this.messages[this.messages.length - 1];
        if (last) last.text = `Error: ${(err as Error).message}`;
      } finally {
        this.busy = false;
        this.render();
      }
    });
    setTimeout(() => {
      const msgs = this.root.querySelector<HTMLDivElement>("#msgs");
      if (msgs) msgs.scrollTop = msgs.scrollHeight;
      this.root.querySelector<HTMLInputElement>("#input")?.focus();
    }, 0);
  }
}

function escapeHtml(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
function escapeAttr(s: string): string {
  return escapeHtml(s).replaceAll("\n", " ");
}

if (typeof customElements !== "undefined" && !customElements.get("beacon-chat")) {
  customElements.define("beacon-chat", BeaconWidget);
}
