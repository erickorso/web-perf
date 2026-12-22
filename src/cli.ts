import { analyze } from "./analyze.js";
import { cruxApiKey } from "./env.js";

const url = process.argv[2];
if (url === undefined || url.length === 0) {
  console.error("Usage: npm run analyze -- https://example.com");
  process.exit(1);
}

const { report, pdfPath } = await analyze(url, cruxApiKey()).catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "The analysis failed.";
  console.error(message);
  process.exit(1);
});
console.log(report.labScore === null ? "Lighthouse score: no data" : `Lighthouse score: ${report.labScore}`);
console.log(report.fieldNote);
for (const metric of report.metrics) {
  const value = metric.value === null ? "no data" : metric.unit === "cls" ? metric.value.toFixed(3) : `${Math.round(metric.value)} ms`;
  console.log(`${metric.label}: ${value} (${metric.rating})`);
}
console.log(`${report.findings.length} findings`);
console.log(pdfPath);
