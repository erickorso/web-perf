import lighthouse from "lighthouse";
import puppeteer from "puppeteer-core";
import { browserLaunch } from "./chrome.js";
import {
  CLS_GOOD,
  CLS_POOR,
  LCP_GOOD_MS,
  LCP_POOR_MS,
  rateLowerIsBetter,
} from "./thresholds.js";
import type { Metric } from "./types.js";

type Audit = {
  numericValue?: number;
  displayValue?: string;
  details?: { type?: string; items?: unknown[] };
};

function auditNumber(audits: Record<string, Audit>, id: string): number | null {
  const value = audits[id]?.numericValue;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function lcpElement(audit: Audit | undefined): string {
  const items = audit?.details?.items;
  const first = items?.[0];
  if (typeof first !== "object" || first === null || !("node" in first)) return "";
  const node = first.node;
  if (typeof node !== "object" || node === null || !("snippet" in node)) return "";
  return typeof node.snippet === "string" ? node.snippet : "";
}

export type LabReading = { metrics: Metric[]; score: number | null; renderBlocking: string[] };

export async function readLab(url: string): Promise<LabReading> {
  const launch = await browserLaunch();
  const browser = await puppeteer.launch({
    executablePath: launch.executablePath,
    headless: launch.headless,
    args: [...launch.args, "--remote-debugging-port=0"],
  });
  try {
    const port = Number(new URL(browser.wsEndpoint()).port);
    const result = await lighthouse(url, {
      logLevel: "error",
      output: "json",
      port,
      onlyCategories: ["performance"],
      formFactor: "mobile",
    });
    const audits = (result?.lhr.audits ?? {}) as Record<string, Audit>;
    const lcp = auditNumber(audits, "largest-contentful-paint");
    const cls = auditNumber(audits, "cumulative-layout-shift");
    const ttfb = auditNumber(audits, "server-response-time");
    const fcp = auditNumber(audits, "first-contentful-paint");
    const tbt = auditNumber(audits, "total-blocking-time");
    const speedIndex = auditNumber(audits, "speed-index");
    const element = lcpElement(audits["largest-contentful-paint-element"]);
    const blocking = (audits["render-blocking-resources"]?.details?.items ?? [])
      .map((item) => (typeof item === "object" && item !== null && "url" in item && typeof item.url === "string" ? item.url : ""))
      .filter((item) => item.length > 0)
      .slice(0, 8);
    const metrics: Metric[] = [];

    if (lcp !== null) {
      metrics.push({
        id: "lcp",
        source: "lab",
        label: "Lab LCP",
        value: lcp,
        unit: "ms",
        rating: rateLowerIsBetter(lcp, LCP_GOOD_MS, LCP_POOR_MS),
        detail: element.length > 0 ? `Element: ${element}` : "Mobile Lighthouse",
      });
    }
    if (cls !== null) {
      metrics.push({
        id: "cls",
        source: "lab",
        label: "Lab CLS",
        value: cls,
        unit: "cls",
        rating: rateLowerIsBetter(cls, CLS_GOOD, CLS_POOR),
        detail: "Mobile Lighthouse",
      });
    }
    if (ttfb !== null) {
      metrics.push({
        id: "ttfb",
        source: "lab",
        label: "Lab TTFB",
        value: ttfb,
        unit: "ms",
        rating: rateLowerIsBetter(ttfb, 800, 1800),
        detail: "Time to first byte, mobile Lighthouse",
      });
    }
    if (fcp !== null) {
      metrics.push({
        id: "fcp",
        source: "lab",
        label: "Lab FCP",
        value: fcp,
        unit: "ms",
        rating: rateLowerIsBetter(fcp, 1800, 3000),
        detail: "First contentful paint",
      });
    }
    if (tbt !== null) {
      metrics.push({
        id: "tbt",
        source: "lab",
        label: "Lab TBT",
        value: tbt,
        unit: "ms",
        rating: rateLowerIsBetter(tbt, 200, 600),
        detail: "Main-thread blocking time. An INP proxy, not INP.",
      });
    }
    if (speedIndex !== null) {
      metrics.push({
        id: "si",
        source: "lab",
        label: "Speed Index",
        value: speedIndex,
        unit: "ms",
        rating: rateLowerIsBetter(speedIndex, 3400, 5800),
        detail: "Visual load speed, mobile Lighthouse",
      });
    }
    metrics.push({
      id: "inp",
      source: "lab",
      label: "Lab INP",
      value: null,
      unit: "ms",
      rating: "unknown",
      detail: "INP does not come from a lab load. It needs CrUX or a session with clicks.",
    });
    const rawScore = result?.lhr.categories?.performance?.score;
    const score = typeof rawScore === "number" && Number.isFinite(rawScore) ? Math.round(rawScore * 100) : null;
    return { metrics, score, renderBlocking: blocking };
  } finally {
    await browser.close();
  }
}
