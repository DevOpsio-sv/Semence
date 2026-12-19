import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const base = process.env.BASE_URL ?? "http://127.0.0.1:4183";
const out = process.env.OUT ?? "docs/evidence/P02C/after";
const widths = [320, 390, 768, 1024, 1440, 1920];
await mkdir(out, { recursive: true });

const browser = await chromium.launch();
try {
  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: width <= 390 ? 844 : 1000 }, deviceScaleFactor: 1 });
    const settle = async () => {
      await page.waitForLoadState("networkidle");
      await page.waitForFunction(() => Array.from(document.images).every((image) => image.complete)).catch(() => undefined);
      await page.waitForTimeout(400);
    };

    await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
    await settle();
    await page.screenshot({ path: `${out}/home-${width}-full.png`, fullPage: true });
    await page.screenshot({ path: `${out}/home-${width}-viewport.png` });
    const catalogue = page.locator("section[aria-labelledby='shop-preview-title']");
    if (await catalogue.count()) await catalogue.screenshot({ path: `${out}/home-catalogue-${width}.png` });

    await page.goto(`${base}/shop`, { waitUntil: "domcontentloaded" });
    await settle();
    await page.screenshot({ path: `${out}/shop-${width}-full.png`, fullPage: true });
    await page.screenshot({ path: `${out}/shop-${width}-viewport.png` });

    await page.goto(`${base}/shop?category=domati`, { waitUntil: "domcontentloaded" });
    await settle();
    await page.screenshot({ path: `${out}/category-${width}-full.png`, fullPage: true });
    await page.screenshot({ path: `${out}/category-${width}-viewport.png` });

    await page.goto(`${base}/shop?q=${encodeURIComponent("Рома")}`, { waitUntil: "domcontentloaded" });
    await settle();
    await page.screenshot({ path: `${out}/shop-verified-${width}-full.png`, fullPage: true });
    await page.screenshot({ path: `${out}/shop-verified-${width}-viewport.png` });

    const href = await page.locator(".catalogue-card").filter({
      has: page.locator("h3", { hasText: /^Домати Рома$/ }),
    }).first().getAttribute("href");
    if (href) {
      await page.goto(`${base}${href}`, { waitUntil: "domcontentloaded" });
      await settle();
      await page.screenshot({ path: `${out}/product-${width}-full.png`, fullPage: true });
      await page.screenshot({ path: `${out}/product-${width}-viewport.png` });
    }
    process.stdout.write(`captured ${width}px\n`);
    await page.close();
  }
} finally {
  await browser.close();
}
