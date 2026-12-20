import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const base = "http://127.0.0.1:3011";
const out = "test-results/storefront-visual";
await mkdir(out, { recursive: true });

const viewports = [
  [320, 720],
  [360, 800],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1024, 768],
  [1440, 900],
  [1920, 1080],
];

const browser = await chromium.launch();
const page = await browser.newPage();

async function settle() {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(async () => {
    const images = Array.from(document.images);
    await Promise.all(images.map((img) => img.complete ? Promise.resolve() : new Promise((resolve) => {
      img.addEventListener("load", resolve, { once: true });
      img.addEventListener("error", resolve, { once: true });
    })));
    window.scrollTo(0, 0);
    document.querySelectorAll(".category-scroller").forEach((node) => { node.scrollLeft = 0; });
  });
}

for (const [width, height] of viewports) {
  await page.setViewportSize({ width, height });
  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  await settle();
  await page.screenshot({ path: `${out}/home-${width}x${height}.png` });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const firstCard = page.locator(".shop-preview-products .catalogue-card").first();
  const cardBox = await firstCard.boundingBox();
  process.stdout.write(`${JSON.stringify({
    page: "home", width, height, overflow,
    firstCardY: cardBox?.y ?? null,
    firstCardBottom: cardBox ? Math.round(cardBox.y + cardBox.height) : null,
    priceVisible: await page.locator(".shop-preview-products .catalogue-card-bottom strong").first().isVisible(),
    actionVisible: await page.locator(".shop-preview-products .catalogue-card-view, .shop-preview-products .catalogue-card-buy button").first().isVisible(),
    hero: await page.locator(".harvest-hero").count(),
    categoryLabel: await page.locator(".category-scroller .crop-link").first().innerText(),
  })}\n`);
}

const extra = [
  ["/shop", "shop"],
  ["/favorites", "favorites"],
  ["/cart", "cart"],
];
for (const [width, height] of [[390, 844], [768, 1024], [1440, 900]]) {
  await page.setViewportSize({ width, height });
  for (const [path, name] of extra) {
    await page.goto(`${base}${path}`, { waitUntil: "networkidle" });
    await settle();
    await page.screenshot({ path: `${out}/${name}-${width}x${height}.png` });
  }
  await page.goto(`${base}/shop`, { waitUntil: "networkidle" });
  const href = await page.locator(".catalogue-card").first().getAttribute("href");
  await page.goto(`${base}${href}`, { waitUntil: "networkidle" });
  await settle();
  await page.screenshot({ path: `${out}/product-${width}x${height}.png` });
}

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${base}/shop?q=${encodeURIComponent("домати")}`, { waitUntil: "networkidle" });
process.stdout.write(`search ${await page.locator("#catalogue-results-title").textContent()}\n`);

await page.goto(`${base}/`, { waitUntil: "networkidle" });
await page.locator(".shop-preview-products .favorite-toggle").first().click();
await page.waitForTimeout(400);
await page.goto(`${base}/favorites`, { waitUntil: "networkidle" });
process.stdout.write(`favorites ${await page.locator(".catalogue-card").count()}\n`);

await page.goto(`${base}/shop`, { waitUntil: "networkidle" });
const productHref = await page.locator(".catalogue-card").first().getAttribute("href");
await page.goto(`${base}${productHref}`, { waitUntil: "networkidle" });
process.stdout.write(`availability ${(await page.locator(".catalogue-specs").innerText()).replace(/\s+/g, " ")}\n`);
process.stdout.write(`addToCart ${await page.getByRole("button", { name: "Добави в количката" }).count()}\n`);
process.stdout.write(`purchaseNote ${await page.locator(".commerce-note").textContent()}\n`);

await browser.close();
