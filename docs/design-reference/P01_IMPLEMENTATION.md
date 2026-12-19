# SEM-P01 — Bright-harvest implementation record

Source: [approved bright-harvest specification](SEMENCE_DESIGN_SPEC.md), revision
`6c3e020`, and the [asset manifest](asset-manifest.json). The private prototype
returned HTTP 401 during verification. The supplied handoff was available inside
`docs/SEMENCE_P01_DESIGN_HANDOFF/`; it was copied to the intended paths without
replacing files. All 30 media files matched the manifest before and after the
copy and were served locally with matching SHA-256 digests. The media remain
illustrative concept assets.

| Reference element | Implementation |
|---|---|
| Compact white header, leaf mark and terracotta dot | `app/components/SiteHeader.tsx`, `Logo.tsx`, `SeedSearch.tsx` and `SiteFooter.tsx`. Native mobile disclosure; Escape restores focus to its summary, and navigation closes it. Search uses a GET form that also works without JavaScript. |
| Panoramic hero and portrait crop | `app/components/HarvestHero.tsx`: exact Bulgarian copy, supplied 760×1060 portrait through 640 px, 1100×472 medium through 1179 px, and 1800×773 wide thereafter. One image request per viewport, high priority. Headline on two lines; shading tracks the text area. |
| Discovery strip, crop arches, shop and editorial sections | `app/routes/home.tsx` and `app/components/StorefrontSections.tsx` use the six supplied crop illustrations, the garden-beds feature and the thematic/journal imagery. Below-fold images load lazily. |
| Branded route shells | `app/routes/shop.tsx` reads the search and allowlisted category from the URL, keeps selections visible and clearable, and reports the empty catalogue. `app/routes/journal.tsx` shows illustrative unpublished topics. `app/routes/garden-planner.tsx` shows a labelled preview with no active calculator. |
| Design system | `app/app.css`: bright-harvest tokens, self-hosted Cyrillic Manrope and Lora with license notices, cream canvas, pale surfaces, and gold reserved for the main hero action. |

## Local visual evidence

Playwright Chromium captured 19 PNGs under `test-results/P01-visual/`.
Home files: `home-{320,390,768,1024,1440,1920}-{viewport,full}.png`.
Route samples: `{shop,journal,garden-planner}-{390,1440}.png`.
Open mobile menu: `home-390-menu.png`.

The first screenshot review caught a three-line headline at 1920 px, cropped
desktop search text at 1024 px and a mobile menu panel that did not fill the
header. These were corrected and the capture set was regenerated and reviewed.
Chromium reported custom Lora and Manrope glyphs for Bulgarian samples. Pixel
sampling behind the white hero copy across the six acceptance viewports and
four breakpoint samples found minimum ratios of 3.30:1 for the large heading,
4.53:1 for the paragraph and 9.31:1 for the outlined action label. The gold
button text contrast is 8.20:1. These are local samples, not accessibility
certification, physical-device testing or field performance measurements.

To reproduce the captures from PowerShell (with Chromium already installed):

```powershell
$env:P01_VISUAL = '1'
npm run test:e2e
Remove-Item Env:P01_VISUAL
```

Playwright can start the server; for separate interactive review use:

```powershell
npm run dev -- --port 4173 --strictPort --host 127.0.0.1
```
