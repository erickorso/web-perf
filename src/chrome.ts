import { existsSync } from "node:fs";
import * as chromeLauncher from "chrome-launcher";

export type BrowserLaunch = {
  executablePath: string;
  args: string[];
  headless: boolean | "shell";
};

export async function browserLaunch(): Promise<BrowserLaunch> {
  if (process.env.VERCEL === "1") {
    const chromium = (await import("@sparticuz/chromium")).default;
    chromium.setGraphicsMode = false;
    return {
      executablePath: await chromium.executablePath(),
      args: chromium.args,
      headless: "shell",
    };
  }
  return {
    executablePath: browserPath(),
    args: ["--no-sandbox", "--disable-gpu"],
    headless: true,
  };
}

export function browserPath(): string {
  const programFiles = process.env.PROGRAMFILES ?? "C:\\Program Files";
  const programFilesX86 = process.env["PROGRAMFILES(X86)"] ?? "C:\\Program Files (x86)";
  const localAppData = process.env.LOCALAPPDATA ?? "";
  const candidates = [
    process.env.CHROME_PATH,
    ...chromeLauncher.Launcher.getInstallations(),
    `${programFiles}\\Google\\Chrome Dev\\Application\\chrome.exe`,
    `${programFiles}\\Google\\Chrome\\Application\\chrome.exe`,
    `${localAppData}\\Google\\Chrome\\Application\\chrome.exe`,
    `${programFiles}\\Microsoft\\Edge\\Application\\msedge.exe`,
    `${programFilesX86}\\Microsoft\\Edge\\Application\\msedge.exe`,
  ];
  const found = candidates.find((path) => path !== undefined && path.length > 0 && existsSync(path));
  if (found === undefined) {
    throw new Error("Chrome or Edge was not found. Install one or set CHROME_PATH.");
  }
  return found;
}
