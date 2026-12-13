// Local development API server bridging Vite `/api/*` directly to netlify/functions/judge.mjs
import http from "node:http";
import handler from "../netlify/functions/judge.mjs";

const PORT = 8788;
const server = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const ch of req) chunks.push(ch);
  const body = Buffer.concat(chunks);
  const fullUrl = `http://127.0.0.1:${PORT}${req.url}`;
  const webReq = new Request(fullUrl, {
    method: req.method,
    headers: req.headers,
    body: ["GET", "HEAD", "OPTIONS"].includes(req.method) ? undefined : body,
  });
  try {
    const webRes = await handler(webReq);
    res.statusCode = webRes.status;
    webRes.headers.forEach((v, k) => res.setHeader(k, v));
    const buf = Buffer.from(await webRes.arrayBuffer());
    res.end(buf);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: String(err) }));
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Local C99 Judge API listening on http://127.0.0.1:${PORT}`);
});
