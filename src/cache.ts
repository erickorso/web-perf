import type { CacheAsset, CacheReport, CacheState, HeaderSnapshot, NetworkReport } from "./types.js";

const ASSET_LIMIT = 8;

function token(cacheControl: string, name: string): boolean {
  return cacheControl.split(",").some((part) => part.trim().toLowerCase() === name || part.trim().toLowerCase().startsWith(`${name}=`));
}

function seconds(cacheControl: string, name: "max-age" | "s-maxage"): number | null {
  const match = cacheControl.toLowerCase().match(new RegExp(`(?:^|,)\\s*${name}\\s*=\\s*(\\d+)`));
  if (!match?.[1]) return null;
  return Number(match[1]);
}

export function classifyCache(status: number, cacheControl: string | null): { state: CacheState; reason: string } {
  if (status < 200 || status >= 400) {
    return { state: "no", reason: `The response was ${status}. It is not a useful copy to serve from cache.` };
  }
  if (cacheControl === null) {
    return { state: "unknown", reason: "Cache-Control was missing. A CDN often treats HTML as DYNAMIC and does not store it." };
  }
  const cache = cacheControl.toLowerCase();
  if (token(cache, "no-store")) {
    return { state: "no", reason: "Cache-Control includes no-store. Neither the browser nor the CDN should store the response." };
  }
  if (token(cache, "private")) {
    return { state: "browser", reason: "Cache-Control is private. The browser may store it. A shared CDN may not." };
  }
  const shared = seconds(cache, "s-maxage");
  const fresh = seconds(cache, "max-age");
  if (token(cache, "no-cache") || ((fresh === 0 || fresh === null) && (shared === null || shared === 0) && !token(cache, "public"))) {
    if (token(cache, "no-cache") || fresh === 0 || shared === 0) {
      return { state: "revalidate", reason: "It can be stored, but it must be revalidated with the origin before reuse." };
    }
  }
  if ((shared !== null && shared > 0) || (fresh !== null && fresh > 0) || token(cache, "public")) {
    const ttl = shared ?? fresh;
    return {
      state: "cacheable",
      reason: ttl === null ? "Cache-Control allows a shared cache." : `Cache-Control allows a shared cache for ${ttl} s.`,
    };
  }
  return { state: "unknown", reason: `Cache-Control "${cacheControl}" does not make clear whether a CDN may store it.` };
}

export function cdnNote(cfCacheStatus: string | null, state: CacheState, age: string | null): string {
  if (cfCacheStatus === null) {
    return "This response has no cf-cache-status. There is no evidence of Cloudflare cache.";
  }
  if (cfCacheStatus === "HIT") {
    const kept = age === null ? "" : ` Age ${age} s.`;
    return `HIT: Cloudflare served a copy and did not go to the origin.${kept} That lowers TTFB.`;
  }
  if (state === "cacheable" || state === "revalidate") {
    return `${cfCacheStatus}: Cloudflare did not serve a fresh copy. If the cache rule allows it, the next anonymous visit can be a HIT.`;
  }
  return `${cfCacheStatus}: the CDN did not store this response. Every visit reaches the origin, and the CDN does not cut that trip.`;
}

function pick(headers: Headers, name: string): string | null {
  const value = headers.get(name);
  return value === null || value.length === 0 ? null : value;
}

async function readAsset(url: string, type: string): Promise<CacheAsset | null> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  try {
    const response = await fetch(parsed, {
      redirect: "follow",
      headers: { "user-agent": "web-perf-lab" },
      signal: AbortSignal.timeout(8000),
    });
    await response.body?.cancel();
    const cacheControl = pick(response.headers, "cache-control");
    const verdict = classifyCache(response.status, cacheControl);
    const cdnStatus = pick(response.headers, "cf-cache-status") ?? pick(response.headers, "x-cache") ?? pick(response.headers, "x-vercel-cache");
    return {
      url: response.url,
      type,
      cacheControl,
      state: verdict.state === "unknown" && cdnStatus === "HIT" ? "cacheable" : verdict.state,
      cdnStatus,
    };
  } catch {
    return null;
  }
}

export async function readCache(headers: HeaderSnapshot, network: NetworkReport): Promise<CacheReport> {
  const classified = classifyCache(headers.status, headers.cacheControl);
  const documentVerdict = classified.state === "unknown" && headers.cfCacheStatus === "HIT"
    ? { state: "cacheable" as const, reason: "Cache-Control was missing. This response was a HIT: the CDN did serve a cached copy." }
    : classified;
  const seen = new Set<string>();
  const candidates = network.slow.filter((item) => {
    if (item.thirdParty || seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  }).slice(0, ASSET_LIMIT);
  const assets = (await Promise.all(candidates.map((item) => readAsset(item.url, item.type)))).filter((item) => item !== null);
  return {
    document: {
      state: documentVerdict.state,
      reason: documentVerdict.reason,
      cdn: cdnNote(headers.cfCacheStatus, documentVerdict.state, headers.age),
    },
    assetsChecked: assets.length,
    assetsCacheable: assets.filter((item) => item.state === "cacheable").length,
    assets,
  };
}
