import { expect, test, type Page } from "@playwright/test";

const categorySlug = encodeURI("/марка/tokita/");
const tokitaPath = categorySlug;
const legacyVegetables = "/magazin/semena-za-zelenchuci/";
const visual = process.env.P02B_VISUAL === "1";
const output = "test-results/P02B-visual";

function priceValue(text: string) {
  const match = text.replace(/\u00a0/g, " ").match(/\d+[.,]\d{2}/);
  if (!match) throw new Error(`No price in ${text}`);
  return Number(match[0].replace(",", "."));
}

async function settleImages(page: Page, selector = "main img") {
  const images = page.locator(selector);
  for (let index = 0; index < await images.count(); index += 1) {
    const image = images.nth(index);
    if (!(await image.isVisible())) continue;
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
      { message: `image ${index} should load` }).toBe(true);
  }
}

test("homepage shows real catalogue navigation, counts and product cards", async ({ page, request }) => {
  const response = await request.get("/");
  expect(response.status()).toBe(200);
  expect(response.headers()["x-robots-tag"]).toContain("noindex");
  const html = await response.text();
  expect(html).toContain("crop-count");
  expect(html).toContain("catalogue-card");
  expect(html).toContain("Зеленчуци");

  await page.goto("/");
  await expect(page.getByRole("link", { name: "Домати, 45 продукта" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Краставици, 19 продукта" })).toBeVisible();
  await expect(page.locator(".shop-preview-products .catalogue-card")).toHaveCount(4);
  await settleImages(page, ".shop-preview-products img");
  const firstHref = await page.locator(".shop-preview-products .catalogue-card").first().getAttribute("href");
  expect(firstHref).toMatch(/^\/produkt\/.+\/$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);
});

test("shop listing is SSR, searchable, filterable, sortable and paginated", async ({ page, request }) => {
  const ssr = await request.get("/shop?category=domati");
  expect(ssr.status()).toBe(200);
  const ssrHtml = await ssr.text();
  expect(ssrHtml).toContain("Домати — Каталог на Семенце");
  expect(ssrHtml).toContain("45");
  expect(ssrHtml).toContain("catalogue-card");
  expect(ssrHtml).toContain('rel="canonical" href="https://semence.bg/shop"');

  await page.goto("/shop");
  await expect(page.locator("#catalogue-results-title")).toContainText("173");
  await expect(page.locator(".catalogue-card")).toHaveCount(12);
  await expect(page.locator(".catalogue-categories a").first()).toHaveAttribute("aria-current", "page");
  const firstPageLinks = await page.locator(".catalogue-pages a[rel]").evaluateAll((links) =>
    links.map((link) => link.getAttribute("href")));
  expect(firstPageLinks.some((href) => href?.includes("page=2"))).toBe(true);

  await page.locator(".catalogue-pages a[rel='next']").click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.locator(".catalogue-card")).toHaveCount(12);
  await expect(page.locator(".catalogue-pages [aria-current='page']")).toHaveText("2");

  const search = page.getByRole("search", { name: "Търсене в каталога" }).getByRole("searchbox");
  await search.fill("домати");
  await search.press("Enter");
  await expect(page).toHaveURL(/q=/);
  await expect(page.locator("#catalogue-results-title")).not.toContainText("173");
  const domatiCount = await page.locator(".catalogue-card").count();
  expect(domatiCount).toBeGreaterThan(0);
  await expect(page.getByRole("search", { name: "Търсене в каталога" }).getByRole("searchbox")).toHaveValue("домати");

  await page.goto("/shop?category=domati");
  await expect(page.locator("h1")).toHaveText("Домати");
  await expect(page.locator(".catalogue-sidebar select[name='category']")).toHaveValue("domati");
  await expect(page.locator("#catalogue-results-title")).toContainText("45");

  await page.goto("/shop?brand=30");
  await expect(page.locator("h1")).toHaveText("TOKITA");
  await expect(page.locator(".catalogue-card")).toHaveCount(6);
  await expect(page.locator(".catalogue-sidebar select[name='brand']")).toHaveValue("30");

  await page.goto("/shop?sort=price-up");
  const ascending = await page.locator(".catalogue-card-bottom strong").allTextContents();
  const ascendingValues = ascending.map(priceValue);
  expect(ascendingValues).toEqual([...ascendingValues].sort((a, b) => a - b));

  await page.goto("/shop?sort=price-down");
  const descending = await page.locator(".catalogue-card-bottom strong").allTextContents();
  const descendingValues = descending.map(priceValue);
  expect(descendingValues).toEqual([...descendingValues].sort((a, b) => b - a));

  await page.goto("/shop?min=2&max=2.5");
  const ranged = await page.locator("#catalogue-results-title").textContent();
  expect(Number(ranged?.match(/\d+/)?.[0])).toBeGreaterThan(0);
  for (const value of (await page.locator(".catalogue-card-bottom strong").allTextContents()).map(priceValue)) {
    expect(value).toBeGreaterThanOrEqual(2);
    expect(value).toBeLessThanOrEqual(2.5);
  }

  await page.goto("/shop?pack=g");
  await expect(page.locator(".catalogue-sidebar select[name='pack']")).toHaveValue("g");
  await expect(page.locator(".catalogue-card").first()).toBeVisible();

  await page.goto("/shop?min=abc");
  await expect(page.getByText("Въведи валиден ценови диапазон")).toBeVisible();

  await page.goto("/shop?q=няматакъвпродуктzzz");
  await expect(page.getByRole("heading", { name: "Няма съвпадения" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Към всички семена" })).toBeVisible();

  await page.goto("/shop?page=999");
  await expect(page.locator(".catalogue-pages [aria-current='page']")).toHaveText("15");
});

test("legacy product, category and brand URLs are preserved without activated redirects", async ({ page, request }) => {
  const category = await request.get(legacyVegetables);
  expect(category.status()).toBe(200);
  const categoryHtml = await category.text();
  expect(categoryHtml).toContain("Семена за зеленчуци — Семенце");
  expect(categoryHtml).toContain(`rel="canonical" href="https://semence.bg${legacyVegetables}"`);

  const brand = await request.get(tokitaPath);
  expect(brand.status()).toBe(200);
  expect(await brand.text()).toContain("TOKITA — Семенце");

  await page.goto("/shop");
  const href = await page.locator(".catalogue-card").first().getAttribute("href");
  expect(href).toMatch(/^\/produkt\/.+\/$/);
  const product = await request.get(href!);
  expect(product.status()).toBe(200);
  const productHtml = await product.text();
  expect(productHtml).toContain(`rel="canonical" href="https://semence.bg${href}"`);
  expect(productHtml).toContain("application/ld+json");

  const noSlash = await request.get(href!.replace(/\/$/, ""), { maxRedirects: 0 });
  expect([200, 301, 308]).toContain(noSlash.status());

  const missing = await request.get("/produkt/nesushtestvuvasht-produkt/");
  expect(missing.status()).toBe(404);
  expect((await request.get("/magazin/nesushtestvashta-kategoriya/")).status()).toBe(404);
});

test("product detail shows truthful SSR content, JSON-LD, gallery and related products", async ({ page }) => {
  await page.goto("/shop");
  const href = await page.locator(".catalogue-card").first().getAttribute("href");
  await page.goto(href!);
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.locator(".catalogue-detail-price")).toBeVisible();
  await expect(page.getByText("Цена от публичния каталог. Поръчки не се приемат.")).toBeVisible();
  await expect(page.locator(".catalogue-specs")).toContainText("Опаковка");
  await expect(page.locator(".catalogue-specs")).toContainText("Марка");
  await expect(page.locator(".catalogue-specs")).toContainText("Наличност");
  await expect(page.locator(".catalogue-specs")).toContainText("Не е потвърдена");
  await expect(page.locator(".catalogue-gallery a").first()).toBeVisible();
  await settleImages(page, ".catalogue-product-layout img");
  await expect(page.locator(".catalogue-detail .catalogue-card")).not.toHaveCount(0);
  await expect(page.locator(".catalogue-breadcrumbs a").first()).toHaveText("Начало");
  await expect(page.getByRole("button", { name: /купи|кошница|поръчай|резервирай/i })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /кошница|поръчай|резервирай/i })).toHaveCount(0);
  expect(await page.locator("main").innerText()).not.toMatch(/Добави в кошницата|Резервирай/i);

  const schema = JSON.parse(await page.locator("script[type='application/ld+json']").textContent() ?? "{}");
  const graph = schema["@graph"] as Record<string, unknown>[];
  const product = graph.find((node) => node["@type"] === "Product");
  const breadcrumbs = graph.find((node) => node["@type"] === "BreadcrumbList");
  expect(product).toBeDefined();
  expect(product?.name).toBe(await page.locator("h1").textContent());
  expect(product?.url).toBe(`https://semence.bg${href}`);
  expect(product).not.toHaveProperty("offers");
  expect(product).not.toHaveProperty("aggregateRating");
  expect(product).not.toHaveProperty("review");
  expect(breadcrumbs).toBeDefined();
  const items = breadcrumbs?.itemListElement as { name: string; position: number; item: string }[];
  expect(items.map((item) => item.name).slice(0, 2)).toEqual(["Начало", "Каталог"]);
  expect(items.at(-1)?.item).toBe(`https://semence.bg${href}`);
  expect(items.map((item) => item.position)).toEqual(items.map((_, index) => index + 1));

  const title = await page.title();
  expect(title).toContain("— Семенце");
  expect(await page.locator("meta[name='description']").getAttribute("content")).toBeTruthy();
});

test("product without source packaging shows the plant photograph and a missing-packaging note", async ({ page }) => {
  await page.goto("/shop?q=" + encodeURIComponent("Фасул Маркони"));
  const card = page.locator(".catalogue-card").filter({ hasText: "Фасул Маркони" }).first();
  await expect(card).toBeVisible();
  await expect(card.locator(".catalogue-photo")).toHaveAttribute("data-role", "verified_cultivar");
  await expect(card.locator(".catalogue-photo-label")).toHaveCount(0);
  await card.click();
  await expect(page.locator("h1")).toContainText("Фасул Маркони");
  await expect(page.locator(".catalogue-gallery-main .catalogue-photo")).toHaveAttribute("data-role", "verified_cultivar");
  await expect(page.locator(".catalogue-media-note")).toHaveText("Оригиналната опаковка не е налична в източника.");
  await expect(page.locator(".catalogue-specs")).toContainText("Не е потвърдена");
});

test("duplicate-like Prekos records keep distinct URLs and titles", async ({ page }) => {
  await page.goto("/shop?q=" + encodeURIComponent("Прекос"));
  const cards = page.locator(".catalogue-card");
  expect(await cards.count()).toBeGreaterThanOrEqual(2);
  const hrefs = await cards.evaluateAll((items) => items.map((item) => item.getAttribute("href")));
  expect(new Set(hrefs).size).toBe(hrefs.length);
  const titles: string[] = [];
  for (const href of hrefs.slice(0, 2)) {
    await page.goto(href!);
    titles.push(await page.title());
  }
  expect(new Set(titles).size).toBe(2);
});

test("mobile filters, keyboard access and no-JS SSR browsing work", async ({ page, browser, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/shop?category=domati");
  const details = page.locator("details.catalogue-mobile-filters");
  await expect(details).toBeVisible();
  await expect(page.locator(".catalogue-sidebar")).toBeHidden();
  const summary = details.locator("summary");
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(details).toHaveAttribute("open", "");
  const mobileCategory = details.locator("select[name='category']");
  await mobileCategory.focus();
  await mobileCategory.selectOption("piper");
  await details.getByRole("button", { name: "Приложи филтрите" }).click();
  await expect(page).toHaveURL(/category=piper/);
  await expect(page.locator("h1")).toHaveText("Пипер/Чушки");
  await expect(page.locator(".catalogue-pages a[rel='next']")).toBeVisible();

  const context = await browser.newContext({ baseURL, javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  try {
    const noJs = await context.newPage();
    await noJs.goto("/shop?category=domati");
    await expect(noJs.getByRole("heading", { level: 1 })).toHaveText("Домати");
    await expect(noJs.locator(".catalogue-card")).toHaveCount(12);
    const href = await noJs.locator(".catalogue-card").first().getAttribute("href");
    await noJs.goto(href!);
    await expect(noJs.locator("h1")).toBeVisible();
    await expect(noJs.locator(".catalogue-breadcrumbs")).toBeVisible();
  } finally {
    await context.close();
  }
});

for (const width of [320, 390, 768, 1024, 1440, 1920]) {
  test(`responsive layout and image loading at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width <= 390 ? 844 : 1000 });
    for (const path of ["/", "/shop", "/shop?category=domati"]) {
      await page.goto(path);
      await expect(page.locator("h1")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(width);
      await settleImages(page);
      expect(await page.locator("main img").evaluateAll((images) =>
        images.every((image) => (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
      if (visual) {
        await page.evaluate(() => window.scrollTo(0, 0));
        const name = path === "/" ? "home" : path === "/shop" ? "shop" : "category";
        await page.screenshot({ path: `${output}/${name}-${width}.png`, fullPage: true });
      }
    }
    await page.goto("/shop?category=domati");
    const href = await page.locator(".catalogue-card").first().getAttribute("href");
    await page.goto(href!);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await settleImages(page);
    if (visual) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: `${output}/product-${width}.png`, fullPage: true });
    }
  });
}
