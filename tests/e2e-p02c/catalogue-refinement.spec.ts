import { expect, test, type Locator, type Page } from "@playwright/test";

async function settleImages(page: Page, selector = "main img") {
  const images = page.locator(selector);
  for (let index = 0; index < await images.count(); index += 1) {
    const image = images.nth(index);
    if (!(await image.isVisible())) continue;
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
      .toBe(true);
  }
}

function cardWithTitle(page: Page, title: RegExp): Locator {
  return page.locator(".catalogue-card").filter({ has: page.locator("h3", { hasText: title }) });
}

test("catalogue cards use 4:3 media areas and never show packaging as primary media", async ({ page }) => {
  await page.goto("/shop");
  const cards = page.locator(".catalogue-card");
  await expect(cards).toHaveCount(12);

  const first = cards.first();
  await expect(first.locator(".catalogue-photo")).toHaveAttribute("data-role", "verified_cultivar");
  await expect(first.locator(".catalogue-photo-label")).toHaveCount(0);
  await expect(first.locator(".catalogue-photo img")).toBeVisible();
  await expect(first.locator("h3")).toHaveText("Краставици Корнишони Левина F1");
  expect(await first.locator("h3").getAttribute("title")).toContain("2гр.");

  const geometry = await first.evaluate((card) => {
    const photo = card.querySelector(".catalogue-photo") as HTMLElement;
    const box = photo.getBoundingClientRect();
    return {
      ratio: box.width / box.height,
      radius: Number.parseFloat(getComputedStyle(card).borderTopLeftRadius),
    };
  });
  expect(geometry.ratio).toBeGreaterThan(1.30);
  expect(geometry.ratio).toBeLessThan(1.37);
  expect(geometry.radius).toBeGreaterThanOrEqual(12);
  expect(geometry.radius).toBeLessThanOrEqual(16);

  const roles = await cards.evaluateAll((items) => items.map((card) => ({
    role: (card.querySelector(".catalogue-photo") as HTMLElement).dataset.role,
    label: card.querySelector(".catalogue-photo-label")?.textContent?.trim() ?? null,
  })));
  expect(roles.every((item) => item.label === null)).toBe(true);
  expect(roles.every((item) => item.role === "fallback" || item.role === "verified_cultivar")).toBe(true);
  expect(roles.some((item) => item.role === "packaging_front")).toBe(false);
  expect(roles.some((item) => item.role === "illustrative_crop")).toBe(false);

  await page.goto("/shop?q=" + encodeURIComponent("Рома"));
  const roma = cardWithTitle(page, /^Домати Рома$/).first();
  await expect(roma).toBeVisible();
  await expect(roma.locator(".catalogue-photo")).toHaveAttribute("data-role", "verified_cultivar");
  await expect(roma.locator(".catalogue-photo-label")).toHaveCount(0);
  expect(await roma.locator(".catalogue-photo img").getAttribute("loading")).toBe("eager");
  expect(await roma.locator(".catalogue-photo img").getAttribute("srcset")).toContain("il-tomato-roma-240.webp 240w");
  expect(await roma.locator("picture source").getAttribute("srcset")).toContain("il-tomato-roma-240.avif 240w");
  expect(await roma.locator(".catalogue-photo img").evaluate((img: HTMLImageElement) => getComputedStyle(img).objectFit))
    .toBe("cover");
});

test("named cultivars use real plant photographs rather than packaging", async ({ page }) => {
  await page.goto("/shop?q=" + encodeURIComponent("Домати Черен"));
  const black = cardWithTitle(page, /^Домати Черен$/).first();
  await expect(black).toBeVisible();
  await expect(black.locator(".catalogue-photo")).toHaveAttribute("data-role", "verified_cultivar");
  await expect(black.locator(".catalogue-photo-label")).toHaveCount(0);
  await expect(black.locator(".catalogue-photo img")).toBeVisible();

  for (const query of ["Куртовска", "Ратунд", "Слоново ухо"]) {
    await page.goto("/shop?q=" + encodeURIComponent(query));
    const card = page.locator(".catalogue-card").first();
    await expect(card, query).toBeVisible();
    await expect(card.locator(".catalogue-photo"), query).toHaveAttribute("data-role", "verified_cultivar");
    await expect(card.locator(".catalogue-photo-label"), query).toHaveCount(0);
    await expect(card.locator(".catalogue-photo img"), query).toBeVisible();
  }
});

test("product without source packaging keeps the plant photograph and states the packaging gap", async ({ page }) => {
  await page.goto("/shop?q=" + encodeURIComponent("Фасул Маркони"));
  const card = cardWithTitle(page, /^Фасул Маркони$/).first();
  await expect(card).toBeVisible();
  await expect(card.locator("h3")).toHaveText("Фасул Маркони");
  expect(await card.locator("h3").getAttribute("title")).toBe("Фасул Маркони 40 гр.");
  const cardPrice = (await card.locator(".catalogue-card-bottom strong").textContent())?.replace(/\u00a0/g, " ").trim();
  const cardPack = (await card.locator(".catalogue-card-bottom span").textContent())?.replace(/\u00a0/g, " ").trim();
  await expect(card.locator(".catalogue-photo")).toHaveAttribute("data-role", "verified_cultivar");
  await card.click();

  await expect(page.locator("h1")).toHaveText("Фасул Маркони 40 гр.");
  await expect(page.locator(".catalogue-gallery-main .catalogue-photo")).toHaveAttribute("data-role", "verified_cultivar");
  await expect(page.locator(".catalogue-media-note")).toHaveText("Оригиналната опаковка не е налична в източника.");
  expect((await page.locator(".catalogue-detail-price").textContent())?.replace(/\u00a0/g, " ").trim()).toBe(cardPrice);
  const specs = page.locator(".catalogue-specs");
  await expect(specs).toContainText("Опаковка");
  await expect(specs).toContainText(cardPack ?? "");
  await expect(specs).toContainText("Наличност");
  await expect(specs).toContainText("Не е потвърдена");
  await expect(page.getByRole("button", { name: /купи|кошница|поръчай|резервирай/i })).toHaveCount(0);
});

test("product gallery shows cultivar photography first then original packaging", async ({ page }) => {
  await page.goto("/shop?q=" + encodeURIComponent("Рома"));
  const href = await cardWithTitle(page, /^Домати Рома$/).first().getAttribute("href");
  expect(href).toMatch(/^\/produkt\/.+\/$/);
  await page.goto(href!);

  const gallery = page.locator(".catalogue-gallery");
  const thumbs = gallery.locator("a");
  await expect(thumbs).toHaveCount(3);
  await expect(thumbs.nth(0)).toHaveAttribute("aria-current", "true");
  await expect(page.locator(".catalogue-gallery-main .catalogue-photo")).toHaveAttribute("data-role", "verified_cultivar");
  await expect(page.locator(".catalogue-gallery-caption .catalogue-role")).toHaveText("Снимка на сорта");
  await expect(page.locator(".catalogue-gallery-caption")).toContainText("Снимка 1 от 3");
  expect(await page.locator(".catalogue-gallery-main img").getAttribute("loading")).toBe("eager");
  expect(await page.locator(".catalogue-gallery-main img").evaluate((img: HTMLImageElement) => img.fetchPriority)).toBe("high");

  await thumbs.nth(0).focus();
  await page.keyboard.press("ArrowRight");
  await expect(thumbs.nth(1)).toHaveAttribute("aria-current", "true");
  await expect(page.locator(".catalogue-gallery-main .catalogue-photo")).toHaveAttribute("data-role", "packaging_front");
  await expect(page.locator(".catalogue-gallery-caption .catalogue-role")).toHaveText("Оригинална опаковка · лице");
  await expect(page.locator(".catalogue-gallery-caption")).toContainText("Снимка 2 от 3");
  expect(await page.locator(".catalogue-gallery-main img").evaluate((img: HTMLImageElement) => getComputedStyle(img).objectFit))
    .toBe("contain");
  await expect(page.locator(".catalogue-gallery-main img")).toHaveAttribute("src", /\/__p02b-media\/(?!il-)[1-9]\d*-\d+\.webp$/);

  await page.keyboard.press("End");
  await expect(thumbs.nth(2)).toHaveAttribute("aria-current", "true");
  await expect(page.locator(".catalogue-gallery-main .catalogue-photo")).toHaveAttribute("data-role", "packaging_back");
  await expect(page.locator(".catalogue-gallery-caption .catalogue-role")).toHaveText("Оригинална опаковка · гръб");
  await page.keyboard.press("ArrowLeft");
  await expect(thumbs.nth(1)).toHaveAttribute("aria-current", "true");
  await page.keyboard.press("Home");
  await expect(thumbs.nth(0)).toHaveAttribute("aria-current", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(thumbs.nth(2)).toHaveAttribute("aria-current", "true");
  await thumbs.nth(1).focus();
  await page.keyboard.press("Enter");
  await expect(thumbs.nth(1)).toHaveAttribute("aria-current", "true");
  await expect(page.locator(".catalogue-gallery-main .catalogue-photo")).toHaveAttribute("data-role", "packaging_front");
  await settleImages(page, ".catalogue-gallery-main img");
  await expect(page.locator(".catalogue-gallery-hint")).toContainText("стрелките");

  await expect(page.locator("h1")).toContainText("Домати Рома");
  await expect(page.getByText("Цена от публичния каталог. Поръчки не се приемат.")).toBeVisible();
  const schema = JSON.parse(await page.locator("script[type='application/ld+json']").textContent() ?? "{}");
  const graph = schema["@graph"] as Record<string, unknown>[];
  const product = graph.find((node) => node["@type"] === "Product");
  expect(product).toBeDefined();
  expect(product).not.toHaveProperty("image");
  expect(product).not.toHaveProperty("offers");
  expect(product).not.toHaveProperty("aggregateRating");
  expect(product).not.toHaveProperty("review");
  expect(await page.locator("script[type='application/ld+json']").textContent()).not.toContain("__p02b-media");
  expect(await page.locator("script[type='application/ld+json']").textContent()).not.toContain("Илюстративна");
  expect(await page.locator("main").innerText()).not.toMatch(/Добави в кошницата|Резервирай/i);
});

test("preview media is local-only, cacheless and serves cultivar photograph formats", async ({ request }) => {
  const shop = await request.get("/shop");
  expect(shop.status()).toBe(200);
  expect(shop.headers()["x-robots-tag"]).toContain("noindex");
  expect(shop.headers()["cache-control"]).toContain("no-store");
  expect(shop.headers()["x-content-type-options"]).toBe("nosniff");
  expect(shop.headers()["content-type"]).toContain("text/html");
  expect(shop.headers()["referrer-policy"]).toBe("no-referrer");
  expect(shop.headers()["permissions-policy"]).toContain("camera=()");
  expect(shop.headers()["pragma"]).toBe("no-cache");

  const webp = await request.get("/__p02b-media/il-tomato-roma-480.webp");
  expect(webp.status()).toBe(200);
  expect(webp.headers()["content-type"]).toBe("image/webp");
  expect(webp.headers()["x-robots-tag"]).toContain("noindex");
  expect(webp.headers()["cache-control"]).toContain("no-store");
  expect(webp.headers()["x-content-type-options"]).toBe("nosniff");
  expect((await webp.body()).subarray(0, 4).toString()).toBe("RIFF");

  const avif = await request.get("/__p02b-media/il-tomato-roma-480.avif");
  expect(avif.status()).toBe(200);
  expect(avif.headers()["content-type"]).toBe("image/avif");
  const avifBytes = await avif.body();
  expect(avifBytes.subarray(4, 8).toString()).toBe("ftyp");
  expect(avifBytes.toString("ascii", 8, 12)).toContain("avif");

  const head = await request.head("/__p02b-media/il-tomato-roma-240.webp");
  expect(head.status()).toBe(200);
  expect(Number(head.headers()["content-length"])).toBeGreaterThan(0);

  for (const path of [
    "/__p02b-media/il-tomato-roma-999.webp",
    "/__p02b-media/il-tomato-roma-480.svg",
    "/__p02b-media/flowers-480.webp",
    "/__p02b-media/..%2Fsemence-media%2Ftomato.webp",
    "/__p02b-media/..%5Csemence-media%5Ctomato.webp",
    "/__p02b-media/..%2F..%2Fpackage.json",
  ]) {
    const denied = await request.get(path);
    expect(denied.status(), path).toBe(404);
  }
  const post = await request.post("/__p02b-media/il-tomato-roma-480.webp");
  expect(post.status()).toBe(404);
});

test("pages reference only local responsive image sources", async ({ page }) => {
  for (const path of ["/shop?q=" + encodeURIComponent("Рома"), "/shop?q=" + encodeURIComponent("Босилек"), "/"]) {
    await page.goto(path);
    const sources = await page.locator("main img, main picture source").evaluateAll((nodes) =>
      nodes.flatMap((node) => [
        node.getAttribute("src") ?? "",
        node.getAttribute("srcset") ?? "",
        node.getAttribute("srcSet") ?? "",
      ]).filter(Boolean));
    expect(sources.length, path).toBeGreaterThan(0);
    const allowed = path === "/"
      ? /^\/(?:__p02b-media|semence-media)\/[a-z0-9-]+(?:-\d+)?\.(webp|avif)$/
      : /^\/__p02b-media\/[a-z0-9-]+-\d+\.(webp|avif)$/;
    for (const value of sources) {
      for (const entry of value.split(",")) {
        const url = entry.trim().split(/\s+/)[0];
        if (!url) continue;
        expect(url, `${path}: ${url}`).toMatch(allowed);
      }
    }
  }
});

test("no-JavaScript mobile filtering remains usable without overlay labels", async ({ page, browser, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/shop?category=domati");
  const details = page.locator("details.catalogue-mobile-filters");
  await expect(details).toBeVisible();
  await expect(details.locator("summary")).toHaveText("Филтри");
  await expect(page.locator(".catalogue-sidebar")).toBeHidden();
  await expect(page.locator(".catalogue-photo-label")).toHaveCount(0);

  const context = await browser.newContext({
    baseURL, javaScriptEnabled: false, viewport: { width: 390, height: 844 },
  });
  try {
    const noJs = await context.newPage();
    await noJs.goto("/shop?category=domati");
    await expect(noJs.getByRole("heading", { level: 1 })).toHaveText("Домати");
    await expect(noJs.locator(".catalogue-card")).toHaveCount(12);
    await expect(noJs.locator(".catalogue-photo-label")).toHaveCount(0);
    const columns = await noJs.locator(".catalogue-grid").evaluate((grid) =>
      getComputedStyle(grid).gridTemplateColumns.split(" ").length);
    expect(columns).toBe(2);
    const detailsNoJs = noJs.locator("details.catalogue-mobile-filters");
    await detailsNoJs.locator("summary").click();
    await expect(detailsNoJs).toHaveAttribute("open", "");
    await detailsNoJs.locator("select[name='category']").selectOption("piper");
    await detailsNoJs.getByRole("button", { name: "Приложи филтрите" }).click();
    await expect(noJs).toHaveURL(/category=piper/);
    await expect(noJs.getByRole("heading", { level: 1 })).toHaveText("Пипер/Чушки");

    await noJs.goto("/shop?q=" + encodeURIComponent("Рома"));
    const href = await noJs.locator(".catalogue-card").filter({
      has: noJs.locator("h3", { hasText: /^Домати Рома$/ }),
    }).first().getAttribute("href");
    await noJs.goto(href!);
    await expect(noJs.locator("h1")).toBeVisible();
    await expect(noJs.locator(".catalogue-gallery-caption .catalogue-role")).toHaveText("Снимка на сорта");
    await expect(noJs.locator(".catalogue-gallery a").first()).toBeVisible();
  } finally {
    await context.close();
  }
});

for (const [width, columns] of [[320, 2], [390, 2], [768, 3], [1024, 3], [1440, 4], [1920, 4]] as const) {
  test(`catalogue layout uses ${columns} columns with 4:3 cards at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width <= 390 ? 844 : 1000 });
    await page.goto("/shop");
    await expect(page.locator(".catalogue-card")).toHaveCount(12);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const metrics = await page.locator(".catalogue-grid").evaluate((grid) => {
      const style = getComputedStyle(grid);
      const cards = Array.from(grid.querySelectorAll(".catalogue-card"));
      const firstRow = cards.slice(0, style.gridTemplateColumns.split(" ").length);
      const heights = firstRow.map((card) => Math.round(card.getBoundingClientRect().height));
      const photos = cards.map((card) => {
        const box = card.querySelector(".catalogue-photo")?.getBoundingClientRect();
        return box ? box.width / box.height : 0;
      });
      const clipped = cards.some((card) => {
        const title = card.querySelector("h3");
        return title ? title.scrollHeight > title.clientHeight + 1 : false;
      });
      return {
        columns: style.gridTemplateColumns.split(" ").length,
        heights,
        minRatio: Math.min(...photos),
        maxRatio: Math.max(...photos),
        clipped,
        sidebarVisible: getComputedStyle(document.querySelector(".catalogue-sidebar") as Element).display !== "none",
        mobileFiltersVisible: getComputedStyle(document.querySelector(".catalogue-mobile-filters") as Element).display !== "none",
      };
    });
    expect(metrics.columns).toBe(columns);
    expect(metrics.minRatio).toBeGreaterThan(1.30);
    expect(metrics.maxRatio).toBeLessThan(1.37);
    expect(new Set(metrics.heights).size).toBe(1);
    expect(metrics.clipped).toBe(false);
    expect(metrics.sidebarVisible).toBe(width >= 1024);
    expect(metrics.mobileFiltersVisible).toBe(width < 1024);
  });
}

test("all 173 product pages SSR render verified photography or an honest fallback", async ({ request }) => {
  test.setTimeout(120_000);
  const paths = new Set<string>();
  for (let page = 1; page <= 15; page += 1) {
    const response = await request.get(`/shop?page=${page}`);
    expect(response.status()).toBe(200);
    const html = await response.text();
    for (const match of html.matchAll(/class="catalogue-card" href="([^"]+)"/g)) paths.add(match[1]);
  }
  expect(paths.size).toBe(173);

  let verified = 0;
  let fallback = 0;
  let packagingPrimary = 0;
  let missingPackagingNotes = 0;
  for (const path of paths) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    const html = await response.text();
    const layoutIndex = html.indexOf("catalogue-product-layout");
    expect(layoutIndex, path).toBeGreaterThan(0);
    const layout = html.slice(layoutIndex);
    const role = layout.match(/data-role="([^"]+)"/)?.[1];
    if (role === "verified_cultivar") verified += 1;
    else if (role === "fallback") fallback += 1;
    else if (role === "packaging_front" || role === "packaging_back" || role === "packaging_gallery") {
      packagingPrimary += 1;
    } else {
      throw new Error(`Unknown media role on ${path}: ${String(role)}`);
    }
    if (layout.slice(0, 9000).includes("Оригиналната опаковка не е налична в източника.")) missingPackagingNotes += 1;
    expect(layout, path).not.toContain("Илюстративна снимка");
  }
  expect(verified).toBe(173);
  expect(fallback).toBe(0);
  expect(packagingPrimary).toBe(0);
  expect(missingPackagingNotes).toBe(1);
  expect(verified + fallback).toBe(173);
});

test("a failed local derivative degrades to a branded fallback without a photo overlay", async ({ page }) => {
  await page.goto("/shop?q=" + encodeURIComponent("Рома"));
  await page.waitForLoadState("networkidle");
  const first = cardWithTitle(page, /^Домати Рома$/).first();
  const image = first.locator("picture img");
  await expect(image).toHaveCount(1);
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await image.evaluate((img: HTMLImageElement) => {
    img.closest("picture")?.querySelectorAll("source").forEach((source) => source.remove());
    img.removeAttribute("srcset");
    img.src = "/__p02b-media/il-missing-999.webp";
  });
  await expect(first.locator(".catalogue-photo-fallback")).toBeVisible();
  await expect(first.locator(".catalogue-photo-fallback")).toContainText("Снимката предстои");
  await expect(first.locator(".catalogue-photo-label")).toHaveCount(0);
});
