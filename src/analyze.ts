import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { readCrux } from "./crux.js";
import { cdnNote, classifyCache, readCache } from "./cache.js";
import { readHeaders } from "./headers.js";
import { renderHtml } from "./html.js";
import { readLab } from "./lab.js";
import { renderPdf } from "./pdf.js";
import { readNetwork } from "./network.js";
import { recommend } from "./recommend.js";
import type { CacheReport, NetworkReport, Report } from "./types.js";

const emptyNetwork = (): NetworkReport => ({
  documentTtfbMs: null,
  documentDurationMs: null,
  requestCount: 0,
  transferBytes: 0,
  thirdPartyCount: 0,
  slow: [],
});

function fallbackCache(headers: { status: number; cacheControl: string | null; cfCacheStatus: string | null; age: string | null }): CacheReport {
  const verdict = classifyCache(headers.status, headers.cacheControl);
  return {
    document: {
      state: verdict.state,
      reason: verdict.reason,
      cdn: cdnNote(headers.cfCacheStatus, verdict.state, headers.age),
    },
    assetsChecked: 0,
    assetsCacheable: 0,
    assets: [],
  };
}

export function assertHttpUrl(input: string): URL {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new Error("The URL is not valid. Use https://…");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Only http or https URLs are analyzed.");
  }
  if (process.env.VERCEL === "1" && isBlockedHost(url.hostname)) {
    throw new Error("That host is not measured from the public deployment.");
  }
  return url;
}

function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host === "0.0.0.0" || host === "::1") return true;
  const parts = host.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) return false;
  const [first, second] = parts;
  if (first === undefined || second === undefined) return false;
  if (first === 10 || first === 127 || first === 0) return true;
  if (first === 169 && second === 254) return true;
  if (first === 172 && second >= 16 && second <= 31) return true;
  return first === 192 && second === 168;
}

export async function analyze(input: string, apiKey: string | undefined): Promise<{ report: Report; pdfPath: string; pdf: string }> {
  const url = assertHttpUrl(input);
  const headers = await readHeaders(url.toString());
  const lab = await readLab(headers.finalUrl);
  const network = await readNetwork(headers.finalUrl).catch(() => emptyNetwork());
  const cache = await readCache(headers, network).catch(() => fallbackCache(headers));
  const field = await readCrux(url.origin, apiKey);
  const metrics = [...lab.metrics, ...field.metrics];
  const report: Report = {
    url: headers.finalUrl,
    fetchedAt: new Date().toISOString(),
    headers,
    metrics,
    findings: recommend(headers, metrics, network, lab.renderBlocking, cache),
    fieldNote: field.note,
    labScore: lab.score,
    network,
    cache,
    renderBlocking: lab.renderBlocking,
  };

  const pdf = await renderPdf(renderHtml(report));
  const encoded = pdf.toString("base64");
  if (process.env.VERCEL === "1") return { report, pdfPath: "", pdf: encoded };

  const stamp = report.fetchedAt.replaceAll(":", "-");
  const slug = url.host.replaceAll(/[^a-z0-9.-]/gi, "_");
  const dir = path.resolve("reports");
  await mkdir(dir, { recursive: true });
  const base = path.join(dir, `${slug}-${stamp}`);
  await writeFile(`${base}.json`, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  const pdfPath = `${base}.pdf`;
  await writeFile(pdfPath, pdf);
  return { report, pdfPath, pdf: encoded };
}
