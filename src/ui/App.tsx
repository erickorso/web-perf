import { Fragment, useState, type FormEvent } from "react";
import { LAB_SCORE_GOOD, rateLabScore } from "../thresholds.js";
import type { CacheState, Metric, Report } from "../types.js";
import { ExplainButton } from "./explain.js";

type Phase =
  | { kind: "empty" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; report: Report; pdf: string };

const ratingText = { good: "good", ni: "needs improvement", poor: "poor", unknown: "no data" } as const;

const cacheText: Record<CacheState, string> = {
  cacheable: "cacheable",
  revalidate: "revalidate",
  browser: "browser only",
  no: "not cacheable",
  unknown: "no data",
};

function initialUrl(): string {
  return new URLSearchParams(window.location.search).get("url") ?? "";
}

function formatValue(metric: Metric): string {
  if (metric.value === null) return "no data";
  if (metric.unit === "cls") return metric.value.toFixed(3);
  return `${Math.round(metric.value)} ms`;
}

function fileSlug(report: Report): string {
  const host = new URL(report.url).host.replaceAll(/[^a-z0-9.-]/gi, "_");
  return `${host}-${report.fetchedAt.replaceAll(":", "-")}`;
}

function download(filename: string, content: BlobPart, type: string): void {
  const href = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(href);
}

function downloadPdf(filename: string, base64: string): void {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  download(filename, bytes, "application/pdf");
}

function headerRows(report: Report): Array<[string, string]> {
  return [
    ["Status", String(report.headers.status)],
    ["Final URL", report.headers.finalUrl],
    ["Cache-Control", report.headers.cacheControl ?? "absent"],
    ["Age", report.headers.age ?? "absent"],
    ["cf-cache-status", report.headers.cfCacheStatus ?? "not Cloudflare, or the header was missing"],
    ["cf-ray", report.headers.cfRay ?? "absent"],
    ["Server", report.headers.server ?? "absent"],
  ];
}

export function App() {
  const [url, setUrl] = useState(initialUrl);
  const [phase, setPhase] = useState<Phase>({ kind: "empty" });

  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const nextUrl = url.trim();
    if (nextUrl.length === 0 || phase.kind === "loading") return;
    setPhase({ kind: "loading" });
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: nextUrl }),
      });
      const body: unknown = await response.json();
      if (!response.ok) {
        const message = typeof body === "object" && body !== null && "error" in body && typeof body.error === "string" ? body.error : "The analysis failed.";
        setPhase({ kind: "error", message });
        return;
      }
      if (typeof body !== "object" || body === null || !("report" in body) || !("pdf" in body) || typeof body.pdf !== "string") {
        setPhase({ kind: "error", message: "The response has no report." });
        return;
      }
      const report = body.report as Report;
      const next = new URL(window.location.href);
      next.searchParams.set("url", report.url);
      window.history.replaceState(null, "", next);
      setUrl(report.url);
      setPhase({ kind: "ready", report, pdf: body.pdf });
    } catch {
      setPhase({ kind: "error", message: "Could not reach the local server." });
    }
  }

  const hint = phase.kind === "error" ? phase.message : "Only http or https. The measurement takes a few seconds.";

  return (
    <div className="bench">
      <header className="bench__bar">
        <div className="container">
          <span className="bench__mark">web-perf</span>
        </div>
      </header>
      <main className="container bench__main">
        <h1>Measure a URL</h1>
        <p className="lead">Web Vitals, load network, and recommendations. Mobile lab and CrUX when a key is present.</p>
        <form className="bench__form" onSubmit={(event) => void onSubmit(event)}>
          <div className="bench__field">
            <label className="bench__label" htmlFor="url">URL</label>
            <input
              id="url"
              className="bench__input"
              name="url"
              type="url"
              inputMode="url"
              autoComplete="url"
              spellCheck={false}
              required
              placeholder="https://erickvargas.es"
              value={url}
              aria-invalid={phase.kind === "error"}
              aria-describedby="url-hint"
              onChange={(event) => setUrl(event.target.value)}
            />
          </div>
          <button className="bench__submit" type="submit" disabled={phase.kind === "loading"}>
            {phase.kind === "loading" ? "Measuring" : "Measure"}
          </button>
        </form>
        <p id="url-hint" className={phase.kind === "error" ? "bench__hint bench__hint--error" : "bench__hint"} role={phase.kind === "error" ? "alert" : undefined}>
          {hint}
        </p>
        <div aria-live="polite" aria-busy={phase.kind === "loading"}>
          {phase.kind === "loading" ? <Loading /> : null}
          {phase.kind === "empty" ? <p className="bench__panel bench__block bench__empty">The report appears here after you measure a URL.</p> : null}
          {phase.kind === "ready" ? <ReportView report={phase.report} pdf={phase.pdf} /> : null}
        </div>
      </main>
    </div>
  );
}

function Loading() {
  return (
    <div>
      <p className="visually-hidden">Measuring the URL.</p>
      <div className="score bench__bone" />
      <ul className="cards">
        <li className="card bench__bone" />
        <li className="card bench__bone" />
        <li className="card bench__bone" />
        <li className="card bench__bone" />
      </ul>
    </div>
  );
}

function FactList({ rows }: { rows: Array<[string, string]> }) {
  return (
    <dl className="card__facts">
      {rows.map(([label, value]) => (
        <Fragment key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

function ReportView({ report, pdf }: { report: Report; pdf: string }) {
  const slug = fileSlug(report);
  const when = new Intl.DateTimeFormat("en-GB", { dateStyle: "short", timeStyle: "medium" }).format(new Date(report.fetchedAt));
  const score = report.labScore ?? null;
  const scoreRating = score === null ? "unknown" : rateLabScore(score);
  return (
    <div className="bench__report">
      <article className="score">
        <div className="card__head">
          <h2 className="score__label">Lab score</h2>
          <ExplainButton id="score" />
        </div>
        <p className={`score__value score__value--${scoreRating}`}>
          {score === null ? "no data" : score}
          {score === null ? null : <span className="score__scale"> of 100</span>}
        </p>
        <FactList rows={[["Rating", ratingText[scoreRating]], ["Measurement", "lab load"]]} />
        <p className="bench__hint">{when}. Mobile Lighthouse. {LAB_SCORE_GOOD} or better.</p>
      </article>
      <ul className="cards">
        {report.metrics.map((metric) => (
          <li className="card" key={`${metric.source}-${metric.id}`}>
            <div className="card__head">
              <p className="card__label">{metric.label}</p>
              <ExplainButton id={metric.id} />
            </div>
            <p className={`card__value card__value--${metric.rating}`}>{formatValue(metric)}</p>
            <FactList
              rows={[
                ["Rating", ratingText[metric.rating]],
                ["Measurement", metric.source === "lab" ? "lab load" : "real users"],
              ]}
            />
            <p className="card__detail">{metric.detail}</p>
          </li>
        ))}
      </ul>
      <p className="bench__note">{report.fieldNote}</p>
      <section className="bench__panel">
        <div className="bench__block">
          <h2>What to change</h2>
          {report.findings.length === 0 ? <p>No measured metric is outside the good threshold.</p> : null}
        </div>
        {report.findings.map((finding) => (
          <article className="bench__block" key={finding.cause}>
            <p className="bench__priority">{finding.priority}</p>
            <p>{finding.cause}</p>
            <p>{finding.change}</p>
          </article>
        ))}
      </section>
      <section className="bench__panel" aria-labelledby="network-title">
        <div className="bench__block">
          <h2 id="network-title">Network</h2>
          <p>
            {report.network.requestCount} {report.network.requestCount === 1 ? "request" : "requests"} · {Math.round(report.network.transferBytes / 1024)} KB transferred · document{" "}
            {report.network.documentDurationMs === null ? "no data" : `${report.network.documentDurationMs} ms`} · third parties {report.network.thirdPartyCount}
          </p>
        </div>
        <div className="bench__scroll">
          <table className="ledger">
            <caption className="visually-hidden">Slowest requests in the load</caption>
            <thead>
              <tr>
                <th scope="col">ms</th>
                <th scope="col">TTFB</th>
                <th scope="col">KB</th>
                <th scope="col">Type</th>
                <th scope="col">URL</th>
              </tr>
            </thead>
            <tbody>
              {report.network.slow.map((item) => (
                <tr key={`${item.startMs}-${item.url}`}>
                  <td>{item.durationMs}</td>
                  <td>{item.ttfbMs === null ? "—" : item.ttfbMs}</td>
                  <td>{Math.round(item.transferBytes / 1024)}</td>
                  <td>{item.thirdParty ? `${item.type} · 3rd` : item.type}</td>
                  <td className="ledger__url">{item.url}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="bench__panel" aria-labelledby="cache-title">
        <div className="bench__block">
          <h2 id="cache-title">Cache and CDN</h2>
          <p>
            Document: {cacheText[report.cache.document.state]}. {report.cache.document.reason}
          </p>
          <p>{report.cache.document.cdn}</p>
          <p>
            First-party static files checked: {report.cache.assetsCacheable} cacheable of {report.cache.assetsChecked}.
          </p>
        </div>
        {report.cache.assets.length > 0 ? (
          <div className="bench__scroll">
            <table className="ledger">
              <caption className="visually-hidden">Cache of first-party static files</caption>
              <thead>
                <tr>
                  <th scope="col">State</th>
                  <th scope="col">CDN</th>
                  <th scope="col">Type</th>
                  <th scope="col">URL</th>
                </tr>
              </thead>
              <tbody>
                {report.cache.assets.map((item) => (
                  <tr key={item.url}>
                    <td>{cacheText[item.state]}</td>
                    <td>{item.cdnStatus ?? "—"}</td>
                    <td>{item.type}</td>
                    <td className="ledger__url">{item.url}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
      <section className="bench__panel">
        <div className="bench__block">
          <h2>Headers</h2>
        </div>
        <dl className="bench__facts">
          {headerRows(report).map(([label, value]) => (
            <Fragment key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </Fragment>
          ))}
        </dl>
      </section>
      <div className="bench__actions">
        <button className="bench__ghost" type="button" onClick={() => downloadPdf(`${slug}.pdf`, pdf)}>
          Download PDF
        </button>
        <button className="bench__ghost" type="button" onClick={() => download(`${slug}.json`, `${JSON.stringify(report, null, 2)}\n`, "application/json")}>
          Download JSON
        </button>
      </div>
    </div>
  );
}
