import type { CacheReport, Finding, HeaderSnapshot, Metric, NetworkReport } from "./types.js";

function formatValue(metric: Metric): string {
  if (metric.value === null) return "no value";
  if (metric.unit === "cls") return metric.value.toFixed(3);
  return `${Math.round(metric.value)} ms`;
}

function kb(bytes: number): string {
  return `${Math.round(bytes / 1024)} KB`;
}

function changeFor(id: Metric["id"]): string {
  if (id === "lcp") return "Identify the LCP element. If it is an image, do not lazy-load it and give it priority. If it is text, remove CSS, fonts, or skeletons that delay paint.";
  if (id === "cls") return "Reserve space for images, fonts, banners, and iframes. Do not insert blocks above the fold after load.";
  if (id === "inp") return "Measure real clicks. Take work off the main thread in the handler: less JS, fewer re-renders, fewer third parties on click.";
  if (id === "tbt") return "Keep animations, sliders, and bundles the LCP does not need out of first paint. Split JS by route.";
  if (id === "fcp" || id === "si") return "Reduce TTFB, render-blocking CSS, and the weight of the first viewport.";
  return "Lower TTFB: edge cache for anonymous HTML, or less origin work before the first byte.";
}

export function recommend(headers: HeaderSnapshot, metrics: Metric[], network: NetworkReport, renderBlocking: string[], cache: CacheReport): Finding[] {
  const findings: Finding[] = [];

  for (const metric of metrics) {
    if (metric.rating !== "poor" && metric.rating !== "ni") continue;
    const priority = metric.rating === "poor" ? "high" : "medium";
    const rating = metric.rating === "poor" ? "poor" : "needs improvement";
    findings.push({
      priority,
      cause: `${metric.label} is ${formatValue(metric)} (${rating}). ${metric.detail}`,
      change: changeFor(metric.id),
    });
  }

  if (cache.document.state !== "cacheable" && headers.cfCacheStatus !== "HIT") {
    findings.push({
      priority: cache.document.state === "no" ? "high" : "medium",
      cause: `The document is not CDN-cacheable: ${cache.document.reason}`,
      change: "Anonymous HTML: Cache-Control public and s-maxage, with no session cookies in the cache key. Personalized HTML stays private or no-store.",
    });
  }

  if (headers.cfCacheStatus !== null && headers.cfCacheStatus !== "HIT") {
    findings.push({
      priority: "medium",
      cause: cache.document.cdn,
      change: "Check the cache rule and the cache key. The second anonymous visit should be a HIT. After a cached HTML deploy, purge.",
    });
  }

  const staleAssets = cache.assets.filter((item) => item.state !== "cacheable" && item.cdnStatus !== "HIT");
  if (staleAssets.length > 0) {
    const first = staleAssets[0];
    findings.push({
      priority: "medium",
      cause: staleAssets.length === 1
        ? `1 first-party static file is not CDN-cacheable: ${first?.url ?? ""}.`
        : `${staleAssets.length} first-party static files are not CDN-cacheable. The first: ${first?.url ?? ""}.`,
      change: "Hashed JS, CSS, fonts, and images: Cache-Control public, long max-age, and immutable. The CDN serves them on HIT and the origin stops repeating them.",
    });
  }

  if (renderBlocking.length > 0) {
    findings.push({
      priority: "high",
      cause: renderBlocking.length === 1
        ? `1 resource blocks rendering: ${renderBlocking[0]}.`
        : `${renderBlocking.length} resources block rendering. The first: ${renderBlocking[0]}.`,
      change: "Keep only above-the-fold CSS in the head. Defer the rest. Do not defer the CSS of the LCP element.",
    });
  }

  const slow = network.slow.filter((item) => item.durationMs >= 800).slice(0, 3);
  for (const item of slow) {
    findings.push({
      priority: item.durationMs >= 1500 ? "high" : "medium",
      cause: `${item.type} took ${item.durationMs} ms (${kb(item.transferBytes)})${item.thirdParty ? ", third party" : ""}. ${item.url}`,
      change: item.type === "img" || item.type === "image"
        ? "Serve the painted size as AVIF or WebP. Lazy-load only if it is not the LCP."
        : item.type === "script"
          ? "Defer the script if it does not paint the LCP. Split the bundle."
          : "Bring the resource closer: cache, less weight, or fewer network hops.",
    });
  }

  const heavy = network.slow.filter((item) => item.transferBytes >= 200_000).slice(0, 3);
  for (const item of heavy) {
    if (slow.some((row) => row.url === item.url)) continue;
    findings.push({
      priority: "high",
      cause: `${item.type} weighs ${kb(item.transferBytes)}. ${item.url}`,
      change: "Cut the file. Image or video: modern format, real size, and poster. JS: code-split.",
    });
  }

  if (network.requestCount > 80) {
    findings.push({
      priority: "medium",
      cause: `The load made ${network.requestCount} requests and transferred ${kb(network.transferBytes)}.`,
      change: "Group static files, drop third parties that do not paint the first viewport, and cache with hashed names.",
    });
  }

  if (network.thirdPartyCount > 8) {
    findings.push({
      priority: "medium",
      cause: `${network.thirdPartyCount} requests go to other hosts.`,
      change: "One tag manager. Analytics and chat after LCP. Embedded video with a facade.",
    });
  }

  return findings;
}
