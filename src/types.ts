import type { Rating } from "./thresholds.js";

export type CacheState = "cacheable" | "revalidate" | "browser" | "no" | "unknown";

export type CacheAsset = {
  url: string;
  type: string;
  cacheControl: string | null;
  state: CacheState;
  cdnStatus: string | null;
};

export type CacheReport = {
  document: {
    state: CacheState;
    reason: string;
    cdn: string;
  };
  assetsChecked: number;
  assetsCacheable: number;
  assets: CacheAsset[];
};

export type HeaderSnapshot = {
  finalUrl: string;
  status: number;
  cacheControl: string | null;
  age: string | null;
  cfCacheStatus: string | null;
  cfRay: string | null;
  server: string | null;
};

export type MetricSource = "lab" | "field";

export type NetworkRequest = {
  url: string;
  type: string;
  startMs: number;
  durationMs: number;
  ttfbMs: number | null;
  transferBytes: number;
  thirdParty: boolean;
  cached: boolean;
};

export type NetworkReport = {
  documentTtfbMs: number | null;
  documentDurationMs: number | null;
  requestCount: number;
  transferBytes: number;
  thirdPartyCount: number;
  slow: NetworkRequest[];
};

export type Metric = {
  id: "lcp" | "inp" | "cls" | "ttfb" | "fcp" | "tbt" | "si";
  source: MetricSource;
  label: string;
  value: number | null;
  unit: "ms" | "cls";
  rating: Rating | "unknown";
  detail: string;
};

export type Finding = {
  priority: "high" | "medium";
  cause: string;
  change: string;
};

export type Report = {
  url: string;
  fetchedAt: string;
  headers: HeaderSnapshot;
  metrics: Metric[];
  findings: Finding[];
  fieldNote: string;
  labScore: number | null;
  network: NetworkReport;
  cache: CacheReport;
  renderBlocking: string[];
};
