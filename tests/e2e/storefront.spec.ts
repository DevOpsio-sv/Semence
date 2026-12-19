import { expect, test } from "@playwright/test";

test("mobile menu opens with the keyboard, dismisses with Escape and closes after navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const menu = page.locator("summary").filter({ hasText: "Меню" });
  const nav = page.getByRole("navigation", { name: "Основна навигация" });
  const search = page.getByRole("search", { name: "Търсене в мобилното меню" }).getByRole("searchbox");

  await expect(nav).toBeHidden();
  await menu.focus();
  await page.keyboard.press("Enter");
  await expect(nav).toBeVisible();
  expect((await menu.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  expect((await search.boundingBox())?.width).toBeGreaterThan(280);
  await page.keyboard.press("Tab");
  await expect(search).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await expect(nav).toBeHidden();

  await menu.click();
  await nav.getByRole("link", { name: "Дневник" }).click();
  await expect(page).toHaveURL(/\/journal$/);
  await expect(nav).toBeHidden();

  await menu.click();
  await search.fill("домати и пипер");
  await search.press("Enter");
  await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe("домати и пипер");
  await expect(nav).toBeHidden();
  await expect(page.getByRole("search", { name: "Търсене в каталога", exact: true }).getByRole("searchbox")).toHaveValue("домати и пипер");
  await expect(page.getByText("Търсене: „домати и пипер“")).toBeVisible();
  await expect(page.getByText(/Няма резултати за този избор/)).toBeVisible();
});

test("category selection and search share URL state and can be cleared", async ({ page, request }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Домати", exact: true }).click();
  await expect(page).toHaveURL(/\/shop\?category=domati$/);
  await expect(page.getByText("Категория: Домати")).toBeVisible();

  const search = page.getByRole("search", { name: "Търсене в каталога", exact: true }).getByRole("searchbox");
  await search.fill("чери");
  await search.press("Enter");
  await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe("чери");
  await page.getByRole("link", { name: "Пипер", exact: true }).click();
  await expect(page.getByText("Категория: Пипер")).toBeVisible();
  await expect(search).toHaveValue("чери");
  await page.reload();
  await expect(page.getByText("Категория: Пипер")).toBeVisible();
  await expect(search).toHaveValue("чери");
  await page.getByRole("link", { name: "Изчисти филтрите" }).click();
  await expect(page).toHaveURL(/\/shop$/);
  await expect(search).toHaveValue("");
  await expect(page.getByText("Категория: Пипер")).toBeHidden();

  await page.getByRole("navigation", { name: "Основна навигация" }).getByRole("link", { name: "Зеленчуци" }).click();
  await expect(page.getByText("Категория: Зеленчуци")).toBeVisible();
  const result = await request.get("/shop?category=unknown");
  expect(result.status()).toBe(200);
  expect(await result.text()).toContain("Категорията не е разпозната.");
  const data = await request.get("/shop.data?category=domati");
  expect(data.status()).toBe(200);
  expect(data.headers()["x-robots-tag"]).toContain("noindex");
  expect(data.headers()["cache-control"]).toContain("no-store");
});

test("native search and links work without JavaScript", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Отгледай своето щастие.");
    await page.locator("summary").filter({ hasText: "Меню" }).click();
    const search = page.getByRole("search", { name: "Търсене в мобилното меню" }).getByRole("searchbox");
    await search.fill("подправки");
    await search.press("Enter");
    await expect(page.getByText("Търсене: „подправки“")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Основна навигация" })).toBeHidden();
  } finally {
    await context.close();
  }
});

const viewports = [
  { width: 320, height: 740, source: "hero-harvest-mobile.webp", dimensions: [760, 1060] },
  { width: 390, height: 844, source: "hero-harvest-mobile.webp", dimensions: [760, 1060] },
  { width: 768, height: 1024, source: "hero-harvest-medium.webp", dimensions: [1100, 472] },
  { width: 1024, height: 768, source: "hero-harvest-medium.webp", dimensions: [1100, 472] },
  { width: 1440, height: 900, source: "hero-harvest.webp", dimensions: [1800, 773] },
  { width: 1920, height: 1080, source: "hero-harvest.webp", dimensions: [1800, 773] },
];

for (const { width, height, source, dimensions } of viewports) {
  test(`hero art direction and local assets at ${width}px`, async ({ page, baseURL }) => {
    const requests: string[] = [];
    const errors: string[] = [];
    page.on("request", (request) => {
      if (["image", "font"].includes(request.resourceType())) requests.push(request.url());
    });
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const hero = page.locator(".harvest-media img");
    await expect.poll(() => hero.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(dimensions[0]);
    expect(await hero.evaluate((image: HTMLImageElement) => [new URL(image.currentSrc).pathname, image.naturalHeight]))
      .toEqual([`/semence-media/${source}`, dimensions[1]]);

    await page.evaluate(() => document.fonts.ready);
    for (const asset of [source, "manrope.woff", "manrope-bold.woff", "lora.woff", "semence-logo.webp"]) {
      expect(requests, asset).toContain(`${baseURL}/semence-media/${asset}`);
    }

    const heading = page.getByRole("heading", { level: 1 });
    const action = page.getByRole("link", { name: "Планирай градината", exact: true });
    expect(await heading.evaluate((element) => {
      const firstLine = document.createRange();
      firstLine.selectNode(element.firstChild!);
      return firstLine.getClientRects().length;
    })).toBe(1);
    for (const control of [heading, action]) {
      const bounds = await control.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(height);
    }
    expect((await action.boundingBox())?.height).toBeGreaterThanOrEqual(44);

    const media = page.locator("main img");
    for (const image of await media.all()) {
      await image.scrollIntoViewIfNeeded();
      await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    }
    expect(requests.every((url) => new URL(url).origin === baseURL)).toBe(true);
    expect(requests.filter((url) => /\/hero-harvest.*\.webp$/.test(url))).toEqual([`${baseURL}/semence-media/${source}`]);
    expect(errors).toEqual([]);

    if (process.env.P01_VISUAL === "1") {
      const output = "test-results/P01-visual";
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: `${output}/home-${width}-viewport.png` });
      await page.screenshot({ path: `${output}/home-${width}-full.png`, fullPage: true });

      if (width === 390) {
        await page.locator("summary").filter({ hasText: "Меню" }).click();
        await page.screenshot({ path: `${output}/home-390-menu.png` });
      }

      if (width === 390 || width === 1440) {
        for (const path of ["shop", "journal", "garden-planner"]) {
          await page.goto(`/${path}`);
          await page.evaluate(() => document.fonts.ready);
          for (const image of await page.locator("main img").all()) {
            await image.scrollIntoViewIfNeeded();
            await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
          }
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({ path: `${output}/${path}-${width}.png`, fullPage: true });
        }
      }
    }
  });
}

test("home and shop reflow when the root text size is doubled", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/", "/shop"]) {
    await page.goto(path);
    await page.addStyleTag({ content: "html { font-size: 200%; }" });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
});
