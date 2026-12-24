# web-perf

Public diagnosis tool: [perf.erickvargas.es](https://perf.erickvargas.es). Report for one URL: headers, mobile Lighthouse, network timings, cache and CDN, and CrUX when a key is present. This repo is the optimization case study behind [erickvargas.es](https://erickvargas.es).

```bash
npm install
npm run ui
npm run analyze -- https://erickvargas.es
npm run type-check
```

`npm run ui` opens http://127.0.0.1:5173. Paste a URL, read the report, and download PDF or JSON.

`CRUX_API_KEY` goes in `.env`. Without it the report does not invent field data. The key comes from Google Cloud: enable the Chrome UX Report API and create an API key. An origin with little traffic may have no sample. PDFs and JSON are written to `reports/`. If stable Chrome is not installed, the CLI uses Chrome Dev or Edge. `CHROME_PATH` forces the binary.

The production UI is a Vite build. `/api/analyze` runs as a Vercel Function with serverless Chromium. Localhost and private IPs are not measured from that deployment.
