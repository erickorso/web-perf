import puppeteer from "puppeteer-core";
import { browserLaunch } from "./chrome.js";
import type { NetworkReport, NetworkRequest } from "./types.js";

const TOP = 25;

type RawEntry = {
  name: string;
  initiatorType: string;
  startTime: number;
  duration: number;
  responseStart: number;
  transferSize: number;
  encodedBodySize: number;
};

function hostOf(value: string): string {
  try {
    return new URL(value).host;
  } catch {
    return "";
  }
}

function toRequest(entry: RawEntry, pageHost: string): NetworkRequest {
  const ttfb = entry.responseStart > 0 ? Math.round(entry.responseStart - entry.startTime) : null;
  return {
    url: entry.name,
    type: entry.initiatorType || "other",
    startMs: Math.round(entry.startTime),
    durationMs: Math.round(entry.duration),
    ttfbMs: ttfb,
    transferBytes: entry.transferSize > 0 ? entry.transferSize : entry.encodedBodySize,
    thirdParty: hostOf(entry.name) !== pageHost && hostOf(entry.name).length > 0,
    cached: entry.transferSize === 0 && entry.encodedBodySize > 0,
  };
}

export async function readNetwork(url: string): Promise<NetworkReport> {
  const launch = await browserLaunch();
  const browser = await puppeteer.launch({
    executablePath: launch.executablePath,
    headless: launch.headless,
    args: launch.args,
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 412, height: 823, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(url, { waitUntil: "load", timeout: 45000 });
    await page.waitForNetworkIdle({ idleTime: 400, timeout: 8000 }).catch(() => undefined);
    const sample = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      const resources = performance.getEntriesByType("resource").map((entry) => {
        const item = entry as PerformanceResourceTiming;
        return {
          name: item.name,
          initiatorType: item.initiatorType,
          startTime: item.startTime,
          duration: item.duration,
          responseStart: item.responseStart,
          transferSize: item.transferSize,
          encodedBodySize: item.encodedBodySize,
        };
      });
      return {
        documentTtfbMs: nav ? Math.round(nav.responseStart) : null,
        documentDurationMs: nav ? Math.round(nav.duration) : null,
        resources,
      };
    });
    const pageHost = hostOf(url);
    const requests = sample.resources
      .map((entry) => toRequest(entry, pageHost))
      .sort((a, b) => b.durationMs - a.durationMs);
    const transferBytes = requests.reduce((sum, item) => sum + item.transferBytes, 0);
    const thirdPartyCount = requests.filter((item) => item.thirdParty).length;
    return {
      documentTtfbMs: sample.documentTtfbMs,
      documentDurationMs: sample.documentDurationMs,
      requestCount: requests.length,
      transferBytes,
      thirdPartyCount,
      slow: requests.slice(0, TOP),
    };
  } finally {
    await browser.close();
  }
}
