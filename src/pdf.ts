import puppeteer from "puppeteer-core";
import { browserLaunch } from "./chrome.js";

export async function renderPdf(html: string): Promise<Buffer> {
  const launch = await browserLaunch();
  const browser = await puppeteer.launch({
    executablePath: launch.executablePath,
    headless: launch.headless,
    args: launch.args,
  });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "14mm", right: "14mm", bottom: "14mm", left: "14mm" },
    });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}
