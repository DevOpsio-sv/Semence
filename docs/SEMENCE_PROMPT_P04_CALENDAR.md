# SEM-P04-CALENDAR — Correct Bulgarian sowing calendar
Execution prompt | Replace the current broken `/calendar` | Scope: accurate crop-by-crop calendar, readable Bulgarian, no public citations

You are the principal product engineer and full-stack React Router/Cloudflare engineer for SEMENCE, a Bulgarian seed and gardening knowledge brand. Implement this calendar correction directly in the existing repository. The current public calendar is not acceptable. The required result is a correct sowing calendar for Bulgaria, written in readable Bulgarian, covering the real Semence catalogue crops.

This prompt supersedes the calendar parts of `docs/SEMENCE_PROMPT_P04.md`. The earlier P04 instruction to leave an empty calendar, or to fill months with generic essays, is no longer the acceptance target. An empty honest calendar is not success. A month card of vague advice is not success. Literal `\u043f\u043e…` text is not success.

Public calendar pages must show **no citations**: no source URLs, footnotes, bibliography, “reviewed on” labels, or “източник” lines.

## 0. Read and establish the baseline before acting
- Read AGENTS.md if present, README.md, docs/PROJECT_CHARTER.md, ADR-0001/0002/0003, DATA_CONTRACT.md, IMPLEMENTATION_STATUS.md, SEMENCE_CLOUDFLARE_ROADMAP.md, SEMENCE_PROMPT_P04.md, SEMENCE_P02B_IMPLEMENTATION.md, SEMENCE_P02C_IMPLEMENTATION.md, and docs/design-reference/SEMENCE_DESIGN_SPEC.md. Treat actual existing files as authoritative.
- Inspect git status if a repository exists, uncommitted files, `app/routes.ts`, `app/routes/calendar.tsx`, admin calendar routes, `app/modules/content/*`, migrations, tests, and the live `/calendar` page. Confirm lint/typecheck/test/build as practical before changes.
- Expected current defects, to be verified on the real page:
  - `/calendar` can render January body text as literal Unicode escape sequences such as `\u043f\u043e\u0434\u0433\u043e\u0442\u043e\u0432\u043a\u0430` instead of Bulgarian.
  - Month cards are generic monthly essays, not a crop-by-crop sowing calendar.
  - `app/routes/calendar.tsx` stores UI copy as `\uXXXX` escapes and dumps each `calendar_entries.body` as paragraphs.
  - `migrations/0006_journal_calendar.sql` models one free-text row per month. Publishing currently requires `source_url` and `reviewed_on`.
  - `docs/evidence/P04/calendar-grid-desktop.png` is a 500 error page, not a calendar. That evidence is invalid. Recapture after the fix.
- Local preview uses `catalogue-preview` mode, loopback host, and `.wrangler/semence-p02b`. A server may already be running. If a preview process is already running, **do not kill it**. Reuse it, or start another documented loopback port if a restart is required. Never bind preview to a public interface.
- Inspect `migrations/` before adding schema. Use the next unused numeric prefix. Do not rename or rewrite already-applied migrations. Apply new migrations only to the correct local persist directory.
- No resetting, deleting, overwriting unrelated local work, dependency churn, remote setup, live changes or Git push. Preserve catalogue honesty, admin auth/CSRF/audit, noindex/no-store, robots disallow-all, and previous ADRs.

## 1. Required calendar
Replace the current `/calendar` with a real Bulgarian sowing calendar.

Coverage:
1. Cover the crops that actually exist in the local Semence catalogue. Start from the live shop categories: домати, краставици, пипер, подправки, дини и пъпеши, цветя. Then add every other crop present in the 173 local products, for example зеле, моркови, лук, салати, тиквички, фасул, грах, цвекло, репички, and any remaining catalogue crops. Do not invent crops that the shop does not sell. Do not omit a catalogue crop because it is inconvenient.
2. For each crop, record the months in which a real action applies:
   - сеитба за разсад
   - сеитба на открито
   - засаждане на разсад
   - грижа, only when it is a concrete seasonal task for that crop
   - беритба
3. Use standard Bulgaria timing. Heat-loving crops such as домати, пипер, патладжан, краставици, тиквови, дини, пъпеши and фасул go outdoors only after late spring frost. South and lowlands can be earlier; mountain and cold basins can be later. State that regional caveat once, in plain Bulgarian, without turning the page into an essay.
4. Empty months stay empty. If a crop has no action in January, do not invent a January task for it. December and January are mostly planning, seed check, and protected early work only where that is actually true for the crop.
5. Distinguish indoor sowing, outdoor sowing, and transplanting. Do not write “засаждане” when the correct action is sowing seed. Do not tell the reader to transplant tomatoes in January on open ground.
6. Timing must be internally consistent across months. If pepper seedlings are sown in February–March, May must not also claim that pepper seed is first sown outdoors as the main method, unless that is a clearly separate late outdoor sowing and is labelled as such.
7. Flowers and herbs need the same crop-level treatment as vegetables. Do not dump all цветя or all подправки into one vague paragraph.

Public presentation:
8. Keep `/calendar`. Render SSR HTML with the full calendar visible without JavaScript.
9. The page must be usable as a sowing calendar: months, crops, and actions. A 12-month grid is acceptable only if each month lists the actual crops and actions. A crop-by-month table is also acceptable if it remains readable at 390 CSS px. Generic month essays are not acceptable.
10. Bulgarian copy only. Real UTF-8 characters in source files, database rows, HTML, screenshots, and tests. `\u0410`-style escapes in rendered text, mojibake, replacement characters, and English leftovers are acceptance failures.
11. Public UI, metadata, and JSON-LD must contain **no citations, source URLs, footnotes, or review-date labels**.
12. Link real catalogue products only when the crop match is real. Do not invent SKU, price, stock, or availability. Unknown stock stays unknown. Draft products remain draft.

Data and admin:
13. Replace the current month-blob model with structured rows, or an equivalent model that can render a true sowing calendar. Minimum fields: crop key/label, month or month range, action type, optional short note, publication status. One free-text paragraph per month is not enough.
14. Change the publish rule so a correct calendar row can be published without a public source field. Remove the public and admin requirement that calendar publication needs `source_url` and `reviewed_on`.
15. Delete or unpublish the current garbled and generic month texts. Do not migrate `\uXXXX` strings into the new table.
16. Admin can still create, edit, publish and archive calendar rows, with existing session, CSRF, role and audit. Unauthorized requests stay denied. Draft rows stay invisible on `/calendar`.
17. Seed the local preview database with the complete corrected calendar so `/calendar` is populated after migration. Do not leave the public page empty.

Correctness bar:
18. The calendar must be factually usable for a Bulgarian home garden. Typical anchors that must not be contradicted:
    - Домати: разсад usually late winter to early spring indoors; outdoor transplant after frost, commonly May in much of the country; harvest in summer into early autumn.
    - Пипер and патладжан: earlier indoor sowing than many outdoor crops, often February–March; transplant after frost, often May; harvest summer to early autumn.
    - Краставици: outdoor sowing or transplant when soil is warm, commonly April–May; not a January outdoor crop.
    - Моркови, грах, спанак, репички, салати: cooler-season outdoor sowings in spring, with a possible late-summer/autumn sowing for some of them.
    - Дини and пъпеши: warm-soil sowing or transplant in spring, harvest in summer.
    - Есенни листни and кореноплодни follow-up sowings belong in late summer where that is standard, not in mid-winter open ground.
19. Do not copy competitor calendar articles, tables, or wording verbatim. Write original Semence copy. Do not paste shop blog text.
20. Do not add yield guarantees, pesticide recipes, or medical claims.

## 2. Implementation details
- Keep existing public URLs and the journal/calendar relationship. Header may keep linking only to routes that work.
- Follow the approved visual identity: existing tokens, Lora/Manrope, mobile-first layout, 16px body, 44px controls, visible focus, no horizontal overflow. The calendar must remain readable at 320 and 390 CSS px. A wide crop table needs a usable small-screen presentation, not clipped columns.
- Storefront calendar code must not query D1 from the UI layer. Keep a server-only content/calendar module.
- Use a reviewed forward migration. If the old `calendar_entries` table cannot represent crop/action rows, add the new structure and stop reading the old blobs on the public page.
- Parameterized SQL only. Do not weaken admin auth, catalogue, or inventory constraints.
- Keep local/preview `noindex`, `no-store`, and existing security headers. Do not enable indexing.
- Preserve catalogue-preview honesty: 173 products remain local drafts unless a later approved publication workflow says otherwise.

## 3. Out of scope and guardrails
- Do not rebuild the journal, planner, cart, checkout, payments, or admin product editor except for the minimum calendar data/admin changes required here.
- Do not deploy, run Wrangler login, create remote D1/R2, change DNS, or modify live `semence.bg`.
- Do not commit secrets, `.dev.vars`, `.wrangler` state, or `data/private`.
- Do not treat P04 evidence screenshots of a 500 page or an empty calendar as proof that the calendar works.
- Update `docs/IMPLEMENTATION_STATUS.md` with the calendar correction, remaining gaps, and the fact that public citations were omitted by request. Do not rewrite historic ADRs.

## 4. Verification — acceptance criteria
Before reporting completion, run the actual existing scripts:
- `npm run lint`
- `npm run typecheck`
- `npm run test`
- `npm run build`
- `npm run test:e2e` and any existing catalogue/content e2e scripts that still apply
Never claim a script ran if it does not exist. Add focused tests. Do not weaken existing assertions.

Required automated coverage:
- `/calendar` SSR HTML contains real Bulgarian month names and at least the core crops домати, краставици and пипер with the correct action types.
- Rendered HTML does not contain the literal string `\u04`.
- Rendered HTML does not contain citation labels such as `http`, `източник`, `reviewed`, or `source_url`.
- Draft calendar rows are not public.
- Admin calendar mutations require auth and CSRF.
- January outdoor transplant of tomatoes is not present.
- A crop with no January action is not given a fake January sowing.

VISUAL VERIFICATION IS REQUIRED:
- Open the actual `/calendar` page in a browser. Read January through December. Confirm the text is Bulgarian, the actions are crop-specific, and no escape sequences are visible.
- Capture local Playwright screenshots at 390 and 1440 CSS px of the full calendar, plus a close crop of January and May.
- Reject and recapture any screenshot that is an error page, an empty calendar, generic month essays, or unreadable encoding.
- Store artifacts under `docs/evidence/P04-calendar/` and report exact paths.
- Check keyboard access, no horizontal overflow, no broken catalogue links, and no new runtime console errors.

Local review:
- Prefer an already running catalogue-preview server. If you must start one, use loopback and a free documented port. Do not kill a user-kept server.
- Apply the new migration to `.wrangler/semence-p02b` after confirming that is still the active preview state path.
- `/healthz` remains 200. `/calendar` remains noindex/no-store.

## 5. Deliver actual result
Return a concise technical report: defects found, schema change, crops covered, month/action rules, encoding fix, citation removal, actual commands and pass/fail outcomes, screenshot paths, and remaining gaps.

State explicitly that nothing was deployed and no remote resources were created. Stop at the local calendar acceptance gate.

Execute the implementation, not another design proposal. Make `/calendar` a correct, readable Bulgarian sowing calendar.
