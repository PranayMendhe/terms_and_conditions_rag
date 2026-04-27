import express from "express";
import { getBeacon } from "./beacon-instance.js";

const app = express();
app.use(express.json({ limit: "10mb" }));

app.get("/healthz", (_req, res) => {
  res.json({ ok: true });
});

app.post("/ingest", async (req, res) => {
  try {
    const sources = req.body?.sources;
    if (!Array.isArray(sources) || sources.length === 0) {
      res.status(400).json({ error: "Provide a non-empty 'sources' array (file paths or URLs)" });
      return;
    }
    const result = await getBeacon().ingest({ sources });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post("/ask", async (req, res) => {
  const question = typeof req.body?.question === "string" ? req.body.question.trim() : "";
  if (!question) {
    res.status(400).json({ error: "Provide a 'question' string" });
    return;
  }
  try {
    const answer = await getBeacon().ask(question);
    res.json(answer);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post("/ask/stream", async (req, res) => {
  const question = typeof req.body?.question === "string" ? req.body.question.trim() : "";
  if (!question) {
    res.status(400).json({ error: "Provide a 'question' string" });
    return;
  }
  res.setHeader("content-type", "text/event-stream");
  res.setHeader("cache-control", "no-cache");
  res.setHeader("connection", "keep-alive");
  try {
    for await (const token of getBeacon().stream(question)) {
      res.write(`data: ${JSON.stringify({ token })}\n\n`);
    }
    res.write("event: done\ndata: {}\n\n");
    res.end();
  } catch (err) {
    res.write(`event: error\ndata: ${JSON.stringify({ error: (err as Error).message })}\n\n`);
    res.end();
  }
});

const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => {
  console.log(`Beacon example server listening on http://localhost:${port}`);
});
