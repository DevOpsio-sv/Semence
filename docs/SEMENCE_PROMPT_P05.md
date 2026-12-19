# SEM-P05 — Garden planner
Execution prompt | Local catalogue preview and P04 journal/calendar expected | Scope: deterministic planner calculation, verified inputs, explainable results

You are the principal product engineer and full-stack React Router/Cloudflare engineer for SEMENCE, a Bulgarian seed and gardening knowledge brand. Implement P05 directly in the existing repository. The goal is a real local garden planner with deterministic, explainable estimates, not a decorative calculator and not invented agronomy.

P05 is the roadmap milestone **Garden planner**: deterministic pure calculation and explainable results, verified inputs/provenance, budget constraints, quantity/units edge cases. Gate: area vs dimensions equivalence, decimals, missing values, insufficient budget, stock changes.

## 0. Read and establish the baseline before acting
- Read AGENTS.md if present, README.md, docs/PROJECT_CHARTER.md, ADR-0001/0002/0003, DATA_CONTRACT.md, CATALOGUE_IMPORT_V1.md, CHECKOUT_INTEGRATION.md, RELEASE_PLAN.md, ENVIRONMENTS.md, IMPLEMENTATION_STATUS.md, SEMENCE_CLOUDFLARE_ROADMAP.md, SEMENCE_P02B_IMPLEMENTATION.md, SEMENCE_P02C_IMPLEMENTATION.md, SEMENCE_PROMPT_P04.md if present, any P04 implementation record, and docs/design-reference/SEMENCE_DESIGN_SPEC.md plus asset-manifest.json. Treat actual existing files as authoritative, not this prompt or any prior chat report alone.
- Inspect git status if a repository exists, uncommitted files, lockfile, `app/routes.ts`, `/garden-planner`, home planner feature, catalogue/cultivation schema, admin, migrations, tests, CI, and security headers. Confirm the current lint/typecheck/test/build baseline as practical before changes.
- P05 depends on P04 being locally present **or** explicitly unfinished. Inspect actual state first. If P04 is incomplete, do not silently implement P04 inside P05. Record the gap. Planner work may proceed only if it does not require unfinished P04 routes; do not invent journal/calendar content to unblock the planner.
- Expected current planner, to be verified: `app/routes/garden-planner.tsx` is still a labelled preview. Copy currently says the calculator is inactive. Header label is `Калкулатор` and already points to `/garden-planner`. Keep that URL.
- Expected catalogue facts, to be verified: local preview has 173 draft products, P02C photography, unknown exact stock, 9 real merchant SKUs, many unknown packs, and 43 source-linked unverified `cultivation_candidate` JSON rows in `catalogue_public_review`. Verified cultivation lives only in `catalogue_cultivation_profiles` (`plant_spacing_mm`, `row_spacing_mm`, `seeds_per_pack`, `source_url`, `verified_on`). The CSV contract uses centimetres; storage uses millimetres. Both spacings are paired. Seed counts are never inferred from pack weight. Public pack data may exist on `catalogue_public_review` as `pack_unit`/`pack_milli`; unknown packs stay unknown. Exact physical stock is unknown unless an inventory movement exists. Observed public `in_stock` is not a quantity.
- Local preview currently used: `catalogue-preview` mode, loopback host, persist path `.wrangler/semence-p02b`. A server may already be running at `http://127.0.0.1:4187/`. If that process is already running, **do not kill it**. Reuse it, or start another documented loopback port if a restart is required. Never bind preview to a public interface.
- Inspect `migrations/` before adding schema. Two files currently share the `0005_` prefix. Use the next unused numeric prefix. Do not rename or rewrite already-applied migrations. Apply new migrations only to the correct local persist directory.
- No resetting, deleting, overwriting unrelated local/uncommitted work, dependency upgrades/churn, remote setup, live changes or Git push. If there is no Git repo, report and continue safely. Preserve P00–P04 work, D1 probes, security headers, catalogue honesty, local-only Wrangler configuration, lockfile and previous ADRs.

## 1. Product scope
Activate `/garden-planner` as a working calculator. Keep the existing URL and P01 visual identity: garden-beds photograph, fresh green surface, Bulgarian copy, mobile-first layout. Replace “calculator inactive” copy only when calculation actually works.

Required inputs, from the charter and roadmap:
1. Area in m², **or** length × width. These two modes must be equivalent: `6 m²` and `2 m × 3 m` produce the same gross area.
2. Growing environment.
3. Season.
4. Light.
5. Goals.
6. Experience.
7. Budget.

Required calculation behaviour:
8. Distinguish **gross usable area** from **planting area** after path/access allocation. Show both numbers. Do not treat the whole gross area as plantable unless the user explicitly chooses a documented zero-path option.
9. Use only verified spacing and pack quantities with provenance (`source_url` + `verified_on`, or an equally explicit verified catalogue field). Unknown stays unknown. If spacing or pack quantity is missing, the result must say the estimate cannot be completed for that crop/product. Do not guess.
10. Never infer seed count from gram or kilogram pack weight. A `g`/`kg` pack without verified `seeds_per_pack` cannot become a seed count.
11. Do **not** feed the 43 unverified `cultivation_candidate` rows into live results, even if they contain ranges copied from merchant descriptions. Those candidates remain review data.
12. Preserve unit types. Area in m², length in m, spacing in mm or cm with one documented conversion, pack counts as integers, money as integer EUR minor units. No JS floating-point money totals. Document rounding for plant counts and pack counts; round packs up only when a verified seeds-per-pack or piece count exists.
13. Explain that results are approximate estimates. No yield, germination, harvest, or “this will succeed” guarantees. Distinguish indicative area planning from agronomic advice.
14. Budget uses real known prices only. If price is unknown, the product cannot be costed. If the estimate exceeds budget, say so and do not hide the overflow. Do not invent discounts, shipping, or free-delivery thresholds.
15. Product suggestions may use only real local catalogue rows. Link to existing product URLs. Do not recommend purchase from fake or unknown availability. Unknown stock must be shown as unknown, not as in stock and not as zero. Observed public stock status may be shown only as an observation, never as sellable quantity. No add-to-cart, reservation, or checkout (P06).
16. If too few products have verified cultivation data for a useful live recommendation, the planner must still calculate area/path/budget structure and then show an honest “insufficient verified crop data” result. Do not fill the gap with generic spacing tables scraped from the web or invented by the model.

Admin/data:
17. If verified cultivation profiles are absent from the preview database, do not fabricate them. Optional: add authenticated admin read/edit for verified cultivation fields only when source URL and verification date are supplied, with CSRF and audit. Unverified candidates may be displayed in admin as unverified review data, never as planner inputs.
18. Preference vocabularies (environment, season, light, goals, experience) must be explicit, finite, and documented. Do not derive them from free-text product descriptions.

## 2. Architecture and implementation details
- Add a real `app/modules/garden-planner` with **pure** calculation functions and a thin server loader/action. Routes must not contain the agronomic arithmetic. Create the directory only when implemented.
- Keep calculation deterministic: same inputs and same verified data produce the same outputs. No random crop picks, no hidden locale-dependent rounding, no current-weather calls.
- Suggested pure outputs: gross area m², path allocation, planting area m², selected crops, plants-per-crop when spacing is verified, packs needed when pack quantity is verified, line costs when price is known, total known cost, budget remainder or deficit, and a per-line provenance/unknowns list.
- Area vs dimensions: accept decimal metres and decimal m² with a documented precision. Reject non-positive, non-numeric, and overflow values with accessible errors. `length × width` must match direct m² within that precision.
- Path allocation must be an explicit input or a documented default that the UI shows. Changing path share must change planting area and therefore plant/pack estimates.
- Missing values: omit the affected quantity, keep the rest of the result, and list what is unknown. Do not coerce unknown to zero.
- Insufficient budget: still show the physical estimate, mark the budget failure, and do not silently drop items to force a fit unless the user asked for a budget-constrained suggestion mode. If you add such a mode, it must be explicit and deterministic.
- Stock changes: planner reads current local catalogue/inventory state. If a later stock movement makes quantity known, the next calculation must reflect it. Unknown remains unknown. Tests must cover a stock change between two calculations.
- SSR first where practical: the form and, after submit, the result explanation should be present in server-rendered HTML. GET with query params or POST+redirect are both acceptable if results are reloadable and shareable without leaking secrets. No client-only calculator as the sole implementation.
- Follow `docs/design-reference/SEMENCE_DESIGN_SPEC.md`. Reuse storefront components, tokens, Lora/Manrope, 16px body, 44px controls, visible focus, labelled errors, skip link, no horizontal overflow. Keep `/garden-planner` in header/footer. Update home planner CTA/copy only so it no longer says the calculator is inactive after it works.
- Keep local/preview `noindex`, `no-store`, robots disallow-all, and existing security headers. Planner result pages are private/no-store. Do not add Offer JSON-LD or fake availability.
- Update protected-path lists if needed so `/garden-planner` cannot be captured by the legacy catalogue archive route.
- Bulgarian UI copy. No English leftover labels on the public planner.

## 3. Out of scope and guardrails
- Do not implement cart, checkout, payments, Speedy, customer accounts, order admin, or production indexing.
- Do not start or redo P04 except for minimal link/copy fixes required because the planner is now active.
- Do not publish catalogue drafts, invent SKUs, invent stock, or treat P02C photographs as proof of cultivation data.
- Do not deploy, run Wrangler login, create remote D1/R2, change DNS, or modify live `semence.bg`.
- Do not commit secrets, `.dev.vars`, `.wrangler` state, or `data/private`.
- Do not wholesale-refactor earlier milestones. Preserve `/healthz`, `/robots.txt`, 404, journal/calendar if present, catalogue routes, admin auth, tests, CI, and security headers.
- Do not claim agronomist approval, yield accuracy, merchant sign-off, or production readiness.
- Update `docs/IMPLEMENTATION_STATUS.md` with accurate P05 results and unresolved data gaps. Add a brief P05 implementation record, including which products had verified spacing/pack data and which results were blocked as unknown. Do not rewrite historic ADRs.

## 4. Verification — acceptance criteria
Before reporting completion, run the actual existing scripts:
- `npm run lint`
- `npm run typecheck`
- `npm run test`
- `npm run build`
- `npm run test:e2e` and any existing P02B/P02C/P04 e2e scripts that still apply
Never claim a script ran if it does not exist. Add focused tests; do not weaken existing assertions.

Required automated coverage for the pure planner and route:
- Area vs dimensions equivalence, including decimals.
- Path allocation reduces planting area.
- Missing spacing, missing pack, gram pack without seed count, missing price, unknown stock.
- Unverified cultivation candidates are ignored.
- Insufficient budget.
- Stock change between calculations.
- Invalid/empty/negative inputs.
- SSR HTML for `/garden-planner` contains the working form, not the old inactive-calculator message, once P05 is done.
- Result page or submitted state is noindex/no-store.
- Existing `/healthz`, 404, journal and catalogue tests still pass.

VISUAL VERIFICATION IS REQUIRED:
- Capture local Playwright screenshots at 390 and 1440 CSS px of the planner form, a successful estimate, a missing-data result, and an insufficient-budget result.
- Review screenshots visually. Fix overflow, contrast, error placement, and mobile form usability, then re-capture. Store artifacts under `docs/evidence/P05/` or the existing evidence location and report exact paths.
- Check keyboard access, labelled errors, no broken product links, and no new runtime console errors. If a browser tool is unavailable, report the blocked checks and do not call P05 complete.

Local review:
- Prefer the already running catalogue-preview server if it is healthy. If you must start one: `npm run dev -- --mode catalogue-preview --host 127.0.0.1 --port 4187 --strictPort`, unless 4187 is occupied by the kept-running process, in which case reuse it or choose another documented loopback port. Do not kill a user-kept server.
- Apply any new migration to `.wrangler/semence-p02b` after confirming that is still the active preview state path.
- `/healthz` remains 200. Planner pages remain noindex/no-store.

## 5. Deliver actual result
Return a concise technical report: baseline discovery, whether P04 was present, changed files, calculation rules and rounding, verified vs unknown cultivation coverage, actual commands and pass/fail/skipped outcomes, screenshot paths, remaining data gaps, and the next proposed P06 cart/orders **without implementing P06**.

State explicitly that nothing was deployed and no remote resources were created. Stop at the local P05 acceptance gate and await approval.

Execute the implementation, not another design proposal. Preserve the working catalogue preview. Make the planner real, deterministic, and honest about unknown crop data.
