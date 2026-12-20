import { test, expect } from "@playwright/test";

const NOINDEX = "noindex, nofollow, noarchive";
const homeTitle = "Семена за градината";

test("home page SSR contains meaningful Bulgarian content and noindex header", async ({ request }) => {
  const res = await request.get("/");
  expect(res.status()).toBe(200);
  expect(res.headers()["x-robots-tag"]).toBe(NOINDEX);
  expect(res.headers()["cache-control"]).toContain("no-store");

  const html = await res.text();
  expect(html).toMatch(/<h1[^>]*>Семена за градината<\/h1>/);
  expect(html).toContain("Търсене на продукти");
  expect(html).not.toMatch(/DEV магазин|Преглед на проекта|тестова доставка|Sandbox|prototype/i);
  expect(html).toContain('lang="bg-BG"');
  expect(html).toContain("Подбрани семена");
  expect(html).toMatch(/href="\/shop\?category=domati"/);
  expect(html).toMatch(/<nav[^>]*aria-label="Основна навигация"/);
});

test("required routes respond with SSR content and noindex", async ({ request }) => {
  const checks = [
    { path: "/shop", text: "Каталогът предстои" },
    { path: "/journal", text: "Все още няма публикувани статии" },
    { path: "/garden-planner", text: "Градински планировчик" },
    { path: "/calendar", text: "Градински календар" },
    { path: "/favorites", text: "Любими" },
  ];

  for (const check of checks) {
    const res = await request.get(check.path);
    expect(res.status(), check.path).toBe(200);
    expect(res.headers()["x-robots-tag"], check.path).toBe(NOINDEX);
    expect(res.headers()["cache-control"], check.path).toContain("no-store");
    expect(await res.text(), check.path).toContain(check.text);
  }
});

test("healthz is minimal liveness response with noindex and no internal details", async ({ request }) => {
  const res = await request.get("/healthz");
  expect(res.status()).toBe(200);
  expect(res.headers()["x-robots-tag"]).toBe(NOINDEX);
  expect(res.headers()["content-type"]).toContain("text/plain");
  const body = await res.text();
  expect(body).toBe("ok");
  expect(body.toLowerCase()).not.toContain("version");
  expect(body.toLowerCase()).not.toContain("secret");
  expect(body.toLowerCase()).not.toContain("cloudflare");
});

test("robots.txt disallows crawling and has noindex header", async ({ request }) => {
  const res = await request.get("/robots.txt");
  expect(res.status()).toBe(200);
  expect(res.headers()["x-robots-tag"]).toBe(NOINDEX);
  const body = await res.text();
  expect(body).toContain("User-agent: *");
  expect(body).toContain("Disallow: /");
});

test("unknown route returns proper 404 with noindex", async ({ request }) => {
  const res = await request.get("/this-page-does-not-exist");
  expect(res.status()).toBe(404);
  expect(res.headers()["x-robots-tag"]).toBe(NOINDEX);
  expect(res.headers()["cache-control"]).toContain("no-store");
  const body = await res.text();
  expect(body).toContain("Страницата не е намерена");
});

test("navigation links function across core pages", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: homeTitle })).toBeVisible();
  await expect(page.getByRole("link", { name: "Отвори календара", exact: true })).toHaveAttribute("href", /\/calendar\?month=\d+/);
  await expect(page.getByRole("navigation", { name: "Основна навигация" }).getByRole("link", { name: "Магазин" })).toHaveAttribute("href", "/shop");

  await page.getByRole("navigation", { name: "Основна навигация" }).getByRole("link", { name: "Магазин" }).click();
  await expect(page).toHaveURL(/\/shop$/);
  await expect(page.getByRole("heading", { name: "Каталогът предстои" })).toBeVisible();

  await page.getByRole("navigation", { name: "Основна навигация" }).getByRole("link", { name: "Дневник" }).click();
  await expect(page).toHaveURL(/\/journal$/);
  await expect(page.getByRole("heading", { name: "Все още няма публикувани статии" })).toBeVisible();

  await page.getByRole("navigation", { name: "Основна навигация" }).getByRole("link", { name: "Градински планер" }).click();
  await expect(page).toHaveURL(/\/garden-planner$/);
  await expect(page.getByRole("heading", { name: "Градински планировчик" })).toBeVisible();

  await page.getByRole("banner").getByRole("link", { name: "семенце. — начало" }).click();
  await expect(page).toHaveURL(/\/$/);
});

for (const width of [320, 390, 768, 1024, 1440, 1920]) {
  test(`responsive layout has no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const paths = ["/", "/shop", "/journal", "/garden-planner", "/favorites"];
    for (const path of paths) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      const overflow = await page.evaluate(() => {
        const el = document.documentElement;
        return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, diff: el.scrollWidth - el.clientWidth };
      });
      expect(overflow.diff, `${path} at ${width}px has horizontal overflow: ${JSON.stringify(overflow)}`).toBeLessThanOrEqual(1);
    }
  });
}

test("keyboard focus is visible on navigation links", async ({ page }) => {
  await page.goto("/");
  const firstNavLink = page.getByRole("navigation", { name: "Основна навигация" }).getByRole("link", { name: "Магазин" });
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Прескочи към съдържанието" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(firstNavLink).toBeFocused();

  const focusStyle = await firstNavLink.evaluate((el) => {
    const s = window.getComputedStyle(el);
    return { outlineStyle: s.outlineStyle, outlineWidth: s.outlineWidth, outlineColor: s.outlineColor };
  });
  expect(focusStyle.outlineStyle).not.toBe("none");
  expect(parseFloat(focusStyle.outlineWidth)).toBeGreaterThan(0);
});
