import type { HeaderSnapshot } from "./types.js";

function pick(headers: Headers, name: string): string | null {
  const value = headers.get(name);
  return value === null || value.length === 0 ? null : value;
}

export async function readHeaders(url: string): Promise<HeaderSnapshot> {
  const response = await fetch(url, {
    redirect: "follow",
    headers: { "user-agent": "web-perf-lab" },
  });
  await response.body?.cancel();
  return {
    finalUrl: response.url,
    status: response.status,
    cacheControl: pick(response.headers, "cache-control"),
    age: pick(response.headers, "age"),
    cfCacheStatus: pick(response.headers, "cf-cache-status"),
    cfRay: pick(response.headers, "cf-ray"),
    server: pick(response.headers, "server"),
  };
}
