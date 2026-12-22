import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export function cruxApiKey(): string | undefined {
  const fromProcess = process.env.CRUX_API_KEY?.trim();
  if (fromProcess !== undefined && fromProcess.length > 0) return fromProcess;

  const file = path.resolve(".env");
  if (!existsSync(file)) return undefined;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("CRUX_API_KEY=")) continue;
    const value = trimmed.slice("CRUX_API_KEY=".length).trim().replace(/^["']|["']$/g, "");
    return value.length > 0 ? value : undefined;
  }
  return undefined;
}
