# SEMENCE — Implementation Prompt 001: Cloudflare-native foundation
Task ID: SEM-P00 | Scope: first implementation only

You are the principal full-stack and platform engineer for SEMENCE, a new Bulgarian gardening e-commerce and knowledge platform. Work directly in the current repository. Implement and verify the smallest production-oriented local foundation; do not build the complete store in this task.

## 1. Discover before changing anything
1. Inspect the repository, AGENTS.md, Git status, existing package/config files, untracked files and all documents under docs/. Read the project charter, ADR-0001, ADR-0002, data contract, checkout integration, owner request and release plan when present. Summarize actual state and conflicts. The repository is expected to contain only docs; do not assume that.
2. Preserve all existing files, local work and source provenance. Do not reset, delete, overwrite unrelated files, run destructive migrations, create/push a remote or modify a live site. Stop and report a blocking conflict rather than silently overwrite. If no Git repository exists, ask before initializing it.
3. New user direction: host the application on Cloudflare Workers, not WordPress/PHP or a VPS. Propose a separate Cloudflare ADR (next available number) referencing and conditionally superseding the earlier WooCommerce-first recommendation. Keep historical ADRs intact, in particular the prohibition on building a payment acquiring/card-processing engine. Explicitly document that a bespoke order/stock subsystem is a deliberate scope change requiring later acceptance after transaction and operator fit gates. Record unresolved merchant/provider decisions.
4. Verify current official Cloudflare documentation and mutually compatible stable React Router, Vite/Cloudflare Vite plugin, TypeScript, Wrangler, Node LTS, test-tool versions. Choose a supported official Cloudflare React Router full-stack template; do not mix React Router framework versions or copy obsolete setup instructions. Record checked docs URLs, exact tool versions and rationale. If network is unavailable, state that rather than guessing current versions. Use a scratch location for scaffolding if necessary, merge only new non-conflicting files into this repository; never discard docs.

## 2. Architecture constraints
- Single-merchant modular monolith; React Router full-stack SSR, Cloudflare Workers + static assets, TypeScript strict, npm or existing package manager (one lockfile only). Prefer native APIs and minimal dependencies. Tailwind CSS only if compatible with template and useful; choose one styling strategy.
- Source-controlled Wrangler config with sensible local defaults. D1 binding local-only for this task, never fabricate a real Cloudflare ID or hardcode another user's resources. Use the actual documented local simulation/configuration mechanism for the chosen Wrangler version. No remote resource creation, login, API token, deployment, DNS change or production configuration changes. Do not claim real Cloudflare readiness without deployment evidence.
- Future isolated staging/production resources and secrets, EU D1 jurisdiction to be selected at creation. Use placeholders only where valid for local tooling and unambiguously non-deployable. Production must remain disabled and require explicit separate provisioning/approval. Document deploy procedure as future work, no CI deploy action.
- Native D1 and R2 bindings (R2 deferred unless essential), no Docker/VM/Kubernetes, no external database/service now, no microservices. No Next.js/OpenNext or WordPress. ORM optional; prefer explicit reviewed SQL for transactional invariants. No second application framework.
- All secrets stay outside Git and browser bundles. No real merchant products, prices, imagery or personal data imported; use clearly synthetic fixtures only. Do not copy the current site or use generated photos as real product images.
- SSR content and Bulgarian locale (bg-BG), mobile first, accessible semantic HTML. Design system colors: leaf #4E7735, fresh green #88AA4E, cream #FFFCF5, pale green #EAF3D9, terracotta #BF704B. Check foreground/background contrast, Cyrillic typography and visible focus. Use actual approved logo only if provided; otherwise accessible text wordmark, no false claims. No generic dashboard aesthetic. Do not implement the complete final visual design now.
- No live checkout, payments, customer accounts, Speedy, order admin, planner business logic, real content migration, GA scripts, secrets or production infra in P00.

## 3. Implement a runnable baseline
A. Establish the official framework's normal file layout; use clear modules as work arrives. Avoid empty placeholder directories. Create a minimal SSR shell and routes:
- / : Bulgarian SEMENCE landing shell with nav and accessible introductory content (not fake real merchant claims).
- /shop : honest empty catalog shell (or explicitly labeled synthetic fixture visible only in local testing).
- /journal : honest empty journal shell.
- /garden-planner : honest placeholder/disabled start state (no fictitious calculation).
- /healthz : minimal process liveness response; do not reveal internal details, secrets, versions or customer data. Document separately what it does NOT guarantee.
- proper 404 response; nav links function. No fake product, payment or delivery interactions.
- All local/preview HTML and dynamic endpoints that might be crawled must enforce noindex via response headers (with tests), and a safe robots.txt response. Explicitly document that noindex is not a substitute for private staging authentication, which is not configured in P00.
- Ensure no cache of personalized state; public shell may be no-store in P00 to avoid accidental cross-user caching.
- Add design tokens, global mobile-first layout and baseline accessible, responsive header/footer; test 320, 390, 768, 1440 widths; no horizontal overflow. Basic CSS, no unneeded animation.
B. Configure reproducible local D1 and migration scripts. A small isolated database capability probe is required before committing to the production commerce data model. Minimal probe tables/fixtures in test-only migration namespace/database, not production schema; unique keys, foreign keys, CHECK constraints. Test that:
  - a batch of statements commits on success;
  - a constraint failure in a later statement rolls back previous statements in that batch;
  - an insufficient-stock guard must cause atomic failure (not simply zero rows updated); demonstrate a database-level abort or other verified equivalent using isolated synthetic test records;
  - concurrent reservations of the last available synthetic unit can result in only one committed acceptance; stock never becomes negative;
  - duplicate request reference is rejected or safely deduplicated and leaves one reservation; multi-line partial depletion rolls back as a unit.
Use supported D1 APIs, prepared statements, no unsupported BEGIN/COMMIT and no real order model. Report exactly whether tests use local simulator or true remote D1; local success does not prove remote behavior. If a probe cannot be made reliable, record a blocking architecture risk and do not implement a real checkout. Do not hide a failure behind mock-only unit tests.
C. Configure one lockfile and reproducible scripts for dev, build, typecheck, lint, test, test:integration, test:e2e (names may follow official template but README must be exact). Use real framework and Worker test runtime compatible with chosen versions. Integration test should actually exercise D1 through local binding, not fake SQL in memory. Add Playwright smoke tests for SSR content, 404, nav and responsive behavior; no hardcoded external network calls. Isolate test database state; do not reset user data. Use a pinned browser/test dependency and supported runtime.
D. Add minimal GitHub Actions CI using a trusted runner, least permissions, lockfile-based install, lint/typecheck/unit/integration/build/Playwright smoke. No Cloudflare credentials or deployment. Configure Windows PowerShell instructions in README (and POSIX where practical), exact tested commands, expected URL, first-run steps, D1 local migration/seed/test commands, and meaningful errors. Include .gitignore for .env, .dev.vars, .wrangler state, dependencies, build/test outputs, credentials/private data; include safe example config only as needed. Do not commit generated dependency directories.
E. Create concise docs/ENVIRONMENTS.md and docs/IMPLEMENTATION_STATUS.md recording environment isolation, credentials policy, architecture gates and actual status. Update existing docs only where necessary to clearly link historical recommendation to new ADR, without erasing any previous analysis. No merchant credential request through chat.

## 4. Suggested layout (adapt to official template)
docs/ (existing, preserved)
app/ (or official framework source directory)
  routes/
  components/
  styles/
  modules/ (create real modules only)
workers/ or official Worker entry location
migrations/ (future application migrations; test probes clearly isolated)
tests/
  integration/
  e2e/
scripts/ (only needed helpers)
.github/workflows/ci.yml
wrangler.jsonc (or official supported format)
vite.config.ts
package.json
package-lock.json (if npm)
tsconfig.json
.gitignore
README.md

## 5. Acceptance criteria — demonstrate, do not assert
- From a clean source checkout, install via lockfile, typecheck, lint, unit/integration tests, build and start local server using documented commands.
- Fetch / and verify meaningful Bulgarian text directly in initial HTML without JS; /shop, /journal, /garden-planner, /healthz, 404 and noindex behave as specified.
- At target widths, no horizontal overflow, nav is usable, keyboard focus visible, contrast adequate for core text; Playwright reports actual results. If no browser binary available, diagnose and report missing evidence.
- Local D1 capability probe demonstrates rollback, last-item concurrency, idempotency/duplicate constraint and multi-line atomicity with synthetic data. Report actual tests, runtime and limitations.
- No committed secrets, private data, production IDs, fabricated catalog/price, real provider calls, live checkout, deployment or domain modification.
- README includes precise Windows setup and tested commands. Existing docs are preserved. No unrelated changes, destructive actions or unrequested dependency platforms.
- CI workflow created and locally validated as far as possible; distinguish CI config checks from actual hosted CI execution.

## 6. Reporting
Return a concise implementation report:
1. Repository discovery and decisions/ADR.
2. Files changed, meaningful content, dependencies and versions.
3. Exact commands executed and actual results (pass/fail/skipped; counts where known).
4. Screenshots if available, URLs tested, D1 local vs remote evidence.
5. Remaining risks/blockers and proposed next task SEM-P01 (brand/design system and responsive storefront).
6. State explicitly whether anything remotely deployed or production modified (must be no).
7. Exact commands for the developer to reproduce the local result on Windows PowerShell.
Do not invent test results. Do not stop at a plan when implementation is possible. Resolve issues within scope and rerun checks. Do not implement subsequent milestones or create a release tag.
