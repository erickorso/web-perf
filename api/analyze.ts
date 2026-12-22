import { handleAnalyze } from "../src/api.js";

export const maxDuration = 120;

export default function handler(request: Parameters<typeof handleAnalyze>[0], response: Parameters<typeof handleAnalyze>[1]): Promise<void> {
  return handleAnalyze(request, response);
}
