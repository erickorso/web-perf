import { LAB_SCORE_GOOD, rateLabScore } from "./thresholds.js";
import type { CacheState, Report } from "./types.js";

const ratingText = { good: "good", ni: "needs improvement", poor: "poor", unknown: "no data" } as const;

function cacheLabel(state: CacheState): string {
  if (state === "cacheable") return "cacheable";
  if (state === "revalidate") return "revalidate";
  if (state === "browser") return "browser only";
  if (state === "no") return "not cacheable";
  return "no data";
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function metricText(value: number | null, unit: "ms" | "cls"): string {
  if (value === null) return "no data";
  if (unit === "cls") return value.toFixed(3);
  return `${Math.round(value)} ms`;
}

export function renderHtml(report: Report): string {
  const score = report.labScore;
  const scoreRating = score === null ? "unknown" : rateLabScore(score);
  const cards = report.metrics
    .map(
      (metric) => `<li class="card">
        <p class="label">${escapeHtml(metric.label)}</p>
        <p class="value value--${metric.rating}">${escapeHtml(metricText(metric.value, metric.unit))}</p>
        <dl class="facts">
          <dt>Rating</dt><dd>${escapeHtml(ratingText[metric.rating])}</dd>
          <dt>Measurement</dt><dd>${metric.source === "lab" ? "lab load" : "real users"}</dd>
        </dl>
        <p class="detail">${escapeHtml(metric.detail)}</p>
      </li>`,
    )
    .join("");
  const findings = report.findings
    .map(
      (finding) => `<li class="finding">
        <p class="meta">${escapeHtml(finding.priority)}</p>
        <p>${escapeHtml(finding.cause)}</p>
        <p>${escapeHtml(finding.change)}</p>
      </li>`,
    )
    .join("");
  const headers = [
    ["Status", String(report.headers.status)],
    ["Final URL", report.headers.finalUrl],
    ["Cache-Control", report.headers.cacheControl ?? "absent"],
    ["Age", report.headers.age ?? "absent"],
    ["cf-cache-status", report.headers.cfCacheStatus ?? "not Cloudflare, or the header was missing"],
    ["cf-ray", report.headers.cfRay ?? "absent"],
    ["Server", report.headers.server ?? "absent"],
  ]
    .map(([label, value]) => `<li><span class="label">${escapeHtml(label ?? "")}</span> ${escapeHtml(value ?? "")}</li>`)
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Report ${escapeHtml(report.url)}</title>
  <style>
    :root {
      --color-paper: oklch(98% 0.006 85); --color-paper-2: oklch(96% 0.008 85);
      --color-ink: oklch(19% 0.01 60); --color-muted: oklch(42% 0.02 60); --color-rule: oklch(86% 0.01 80);
      --color-ok: oklch(42% 0.12 150); --color-bad: oklch(46% 0.16 25);
      --font-body: "Host Grotesk", ui-sans-serif, system-ui, sans-serif;
      --font-outlier: "Atkinson Hyperlegible Mono", ui-monospace, monospace;
    }
    @page { size: A4; }
    html, body { overflow-x: clip; }
    body { margin: 0; background: var(--color-paper); color: var(--color-ink); font-family: var(--font-body); line-height: 1.45; }
    h1, h2, p { margin: 0; }
    h1, h2 { font-weight: 500; overflow-wrap: anywhere; }
    h1 { font-size: 1.2rem; }
    h2 { margin-top: 16px; font-size: 1rem; }
    .score, .card, .finding { break-inside: avoid; background: var(--color-paper-2); border: 1px solid var(--color-rule); border-radius: 10px; padding: 12px 14px; }
    .score { margin-top: 16px; }
    .score .value { font-size: 2.4rem; }
    .label, .meta, .detail { font-size: 0.8rem; color: var(--color-muted); }
    .value { font-family: var(--font-outlier); font-variant-numeric: tabular-nums; font-size: 1.5rem; line-height: 1.1; margin: 4px 0; }
    .value--good { color: var(--color-ok); }
    .value--poor { color: var(--color-bad); }
    .cards, .list { list-style: none; padding: 0; margin: 12px 0 0; }
    .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .finding, .list li { margin-top: 8px; }
    .detail { margin-top: 6px; overflow-wrap: anywhere; }
    .unit { font-family: var(--font-body); font-size: 0.8rem; color: var(--color-muted); }
    .facts { display: grid; grid-template-columns: 6.5rem minmax(0, 1fr); gap: 2px 8px; margin: 8px 0 0; }
    .facts dt, .facts dd { margin: 0; font-size: 0.8rem; }
    .facts dt { color: var(--color-muted); }
    .note { margin-top: 12px; }
  </style>
</head>
<body>
  <article>
    <h1>Performance report</h1>
    <p>${escapeHtml(report.url)}</p>
    <p class="meta">${escapeHtml(report.fetchedAt)}</p>
    <section class="score">
      <p class="label">Lab score</p>
      <p class="value value--${scoreRating}">${score === null ? "no data" : `${score} <span class="unit">of 100</span>`}</p>
      <dl class="facts">
        <dt>Rating</dt><dd>${escapeHtml(ratingText[scoreRating])}</dd>
        <dt>Measurement</dt><dd>lab load</dd>
      </dl>
      <p class="meta">Mobile Lighthouse. ${LAB_SCORE_GOOD} or better.</p>
    </section>
    <ul class="cards">${cards}</ul>
    <p class="note meta">${escapeHtml(report.fieldNote)}</p>
    <h2>What to change</h2>
    ${findings.length === 0 ? "<p>No measured metric is outside the good threshold.</p>" : `<ul class="list">${findings}</ul>`}
    <h2>Cache and CDN</h2>
    <p>Document: ${escapeHtml(cacheLabel(report.cache.document.state))}. ${escapeHtml(report.cache.document.reason)}</p>
    <p class="note">${escapeHtml(report.cache.document.cdn)}</p>
    <p class="meta">First-party static files checked: ${report.cache.assetsCacheable} cacheable of ${report.cache.assetsChecked}.</p>
    <ul class="list">${report.cache.assets
      .map((item) => `<li><span class="label">${escapeHtml(cacheLabel(item.state))} · ${escapeHtml(item.cdnStatus ?? "no CDN")}</span> ${escapeHtml(item.url)}</li>`)
      .join("")}</ul>
    <h2>Headers</h2>
    <ul class="list">${headers}</ul>
    <h2>Network</h2>
    <p class="meta">${report.network.requestCount} ${report.network.requestCount === 1 ? "request" : "requests"} · ${Math.round(report.network.transferBytes / 1024)} KB · document ${report.network.documentDurationMs ?? "no data"} ms · third parties ${report.network.thirdPartyCount}</p>
    <ul class="list">${report.network.slow
      .slice(0, 12)
      .map(
        (item) =>
          `<li><span class="label">${item.durationMs} ms · ${escapeHtml(item.type)}${item.thirdParty ? " · third party" : ""}</span> ${escapeHtml(item.url)}</li>`,
      )
      .join("")}</ul>
  </article>
</body>
</html>
`;
}
