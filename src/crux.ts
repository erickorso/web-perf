import {
  CLS_GOOD,
  CLS_POOR,
  INP_GOOD_MS,
  INP_POOR_MS,
  LCP_GOOD_MS,
  LCP_POOR_MS,
  rateLowerIsBetter,
} from "./thresholds.js";
import type { Metric } from "./types.js";

type CruxMetric = {
  percentiles?: { p75?: number | string };
};

type CruxResponse = {
  record?: {
    metrics?: Record<string, CruxMetric>;
  };
  error?: { code?: number; message?: string };
};

const METRICS = [
  {
    id: "lcp" as const,
    key: "largest_contentful_paint",
    label: "Field LCP",
    unit: "ms" as const,
    good: LCP_GOOD_MS,
    poor: LCP_POOR_MS,
  },
  {
    id: "inp" as const,
    key: "interaction_to_next_paint",
    label: "Field INP",
    unit: "ms" as const,
    good: INP_GOOD_MS,
    poor: INP_POOR_MS,
  },
  {
    id: "cls" as const,
    key: "cumulative_layout_shift",
    label: "Field CLS",
    unit: "cls" as const,
    good: CLS_GOOD,
    poor: CLS_POOR,
  },
];

export async function readCrux(origin: string, apiKey: string | undefined): Promise<{
  metrics: Metric[];
  note: string;
}> {
  if (apiKey === undefined || apiKey.length === 0) {
    return {
      metrics: [],
      note: "CrUX was not queried: CRUX_API_KEY is missing from .env. Without a key there is no field data, and none is invented.",
    };
  }

  const response = await fetch(
    `https://chromeuxreport.googleapis.com/v1/records:queryRecord?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        origin,
        formFactor: "PHONE",
        metrics: METRICS.map((item) => item.key),
      }),
    },
  );
  const body = (await response.json()) as CruxResponse;
  if (!response.ok || body.record?.metrics === undefined) {
    const message = body.error?.message ?? `HTTP ${response.status}`;
    return {
      metrics: [],
      note: `CrUX has no field data for ${origin} (${message}).`,
    };
  }

  const metrics = METRICS.flatMap((item): Metric[] => {
    const raw = body.record?.metrics?.[item.key]?.percentiles?.p75;
    const value = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : Number.NaN;
    if (!Number.isFinite(value)) return [];
    return [
      {
        id: item.id,
        source: "field",
        label: item.label,
        value,
        unit: item.unit,
        rating: rateLowerIsBetter(value, item.good, item.poor),
        detail: "p75, phone, CrUX origin",
      },
    ];
  });

  return {
    metrics,
    note: metrics.length === 0 ? "CrUX responded without a usable p75." : "Field: CrUX p75 on phone.",
  };
}
