import type { IncomingMessage, ServerResponse } from "node:http";
import { analyze } from "./analyze.js";
import { cruxApiKey } from "./env.js";

const MAX_BODY = 2048;
let busy = false;

function send(res: ServerResponse, status: number, body: unknown): void {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(json),
  });
  res.end(json);
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > MAX_BODY) throw new Error("The request body is too large.");
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function readUrl(raw: string): string {
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || parsed === null || !("url" in parsed) || typeof parsed.url !== "string") {
    return "";
  }
  return parsed.url.trim();
}

export async function handleAnalyze(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== "POST") {
    send(res, 405, { error: "Use POST." });
    return;
  }
  if (busy) {
    send(res, 409, { error: "A measurement is already running." });
    return;
  }
  busy = true;
  try {
    const url = readUrl(await readBody(req));
    if (url.length === 0) {
      send(res, 400, { error: "The URL is missing." });
      return;
    }
    const { report, pdf } = await analyze(url, cruxApiKey());
    send(res, 200, { report, pdf });
  } catch (error) {
    const message = error instanceof SyntaxError ? "The body is not JSON." : error instanceof Error ? error.message : "The analysis failed.";
    if (!res.headersSent) send(res, 400, { error: message });
  } finally {
    busy = false;
  }
}
