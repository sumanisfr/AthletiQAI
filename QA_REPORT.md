# Quality Assurance Report — AthletiQ AI

**Platform:** AthletiQ AI — Explainable AI-Powered Multi-Sport Athlete Performance Analysis and Talent Discovery Platform  
**Academic Project:** Indira Gandhi Institute of Technology, Sarang • Department of CSEA • Group G4 • Guide: Dr. Biswanath Sethi  
**Report Date:** 2026-12-11

---

## Executive Summary

All five mandatory QA and debugging passes were executed against the completed codebase and the **AthletiQ AI Visual Blueprint** alignment across the Python FastAPI AI microservice, Node.js/Express TypeScript backend, MongoDB persistence layer, and React/Vite TypeScript frontend. All discovered defects were resolved in source code and verified via full post-edit regression runs.

| Test Layer | Command Executed | Result | Scope & Notes |
|---|---|---|---|
| Python AI & CV Suite | `cd ai-service; .\.venv\Scripts\python.exe -m pytest -v` | **11 passed** (8.41s) | Deterministic scoring, normalization, cricket overs, zero denominators, SHAP ML pipeline, OpenCV running-form CV pipeline |
| Backend TypeScript & Build | `npm --prefix backend run typecheck; npm --prefix backend run build` | **Passed** (0 errors) | Strict TS compilation to `backend/dist` (including `/opportunities/organizer/summary`) |
| Backend API & Security Suite | `npm --prefix backend test` | **5 passed** (6.40s) | Auth, refresh rotation + reuse revocation, sport invariants, idempotency, self-verification block, MIME spoofing, PDF generation, RBAC, discovery |
| Frontend TypeScript & Build | `npm --prefix frontend run typecheck; npm --prefix frontend run build` | **Passed** (0 errors) | Route-split Vite production bundle for all 23 Blueprint screens |
| Frontend Unit & Routing Suite | `npm --prefix frontend test` | **3 passed** (442ms) | Blueprint landing page, unauthenticated redirect, and honest Model Card transparency check |
| Playwright E2E (Chromium Desktop + Mobile 390) | `npx playwright test --reporter=list` | **8 passed** (24.6s) | Overflow checks across `360/390/768/1024/1440/1920px`, dark & light themes, Athlete, Coach, Scout, Organization, and Admin journeys |

---

## Pass-by-Pass Verification Log

### PASS 1 — Architecture, Installation, and Build Verification
- **Commands Executed:**
  - `cd ai-service; .\.venv\Scripts\python.exe -m pytest -v`
  - `npm --prefix backend run typecheck; npm --prefix backend run build`
  - `npm --prefix frontend run typecheck; npm --prefix frontend run build`
  - Verified live services running (`uvicorn` on `:8000`, Express backend on `:4000`, Vite frontend on `:5173`) and `GET http://127.0.0.1:4000/api/v1/health` returning `status: "ok"`, `database.connected: true`, `aiService.healthy: true`.
- **Defects Found & Fixed:**
  1. **Mongoose `stop()` & `MulterError` TypeScript mismatches** (`backend/src/config/db.ts`, `backend/src/middleware/errorHandler.ts`) — fixed type narrowing.
  2. **Blueprint TypeScript field alignment** (`DashboardPage.tsx`, `EvaluationDetailPage.tsx`, `PerformancePage.tsx`, `VideoAndReportsPage.tsx`) — aligned `m.key`, `evalDoc.evaluatedAt`, `evalDoc.explanation.topStrengths`, and `r.recordStatus` to match `frontend/src/types/index.ts`.
- **Pass 1 Status:** **Passed**.

### PASS 2 — Functional Integration and User Workflows
- **Commands Executed:**
  - `npm --prefix backend test`
  - `npx playwright test --reporter=list`
- **Defects Found & Fixed:**
  1. **MongoDB Compound Index `E11000` on `idempotencyKey: null` (`backend/src/models/Performance.ts`):** Replaced `sparse: true` with `partialFilterExpression: { idempotencyKey: { $type: "string" } }`.
  2. **Mongoose Global `sanitizeFilter` Breaking Internal `$ne` Queries (`backend/src/config/db.ts`):** Removed global `sanitizeFilter` while preserving Express-layer recursive `sanitizeNoSqlMiddleware`.
  3. **Idempotency Key Collision Across Submissions (`frontend/src/pages/PerformanceEntryPage.tsx`):** Used per-submit `crypto.randomUUID()`.
  4. **Missing Organization Pipeline Aggregation Endpoint (`backend/src/routes/networkingAndOpportunityRoutes.ts`):** Implemented `GET /api/v1/opportunities/organizer/summary` to power the 5-stage Academy & Organization applicant pipeline dashboard (`/organization/dashboard`).
  5. **Accessible Metric Input Label Association (`frontend/src/pages/PerformanceEntryPage.tsx`):** Bound explicit `htmlFor`/`id` attributes on dynamic sport metric inputs so screen readers and Playwright label queries target the exact numeric field reliably.
- **Pass 2 Status:** **Passed**.

### PASS 3 — AI and Mathematical Correctness
- **Commands Executed:**
  - `cd ai-service; .\.venv\Scripts\python.exe -m pytest -v` (11 tests)
  - Live evaluation round-trip via `POST /api/v1/evaluations` and `/evaluations/:id`
- **Verified Behaviors:**
  - Cricket: `29` legal deliveries → `4.5` display overs, `29/6 = 4.8333...` completed-equivalent overs, economy `29 / (29/6) = 6.0`; zero denominators display `"Unavailable"` cleanly rather than `Infinity`/`NaN`.
  - Football: Goalkeeper evaluation avoids goal-scoring penalties via position-specific weights.
  - Basketball: `field_goals_made > field_goals_attempted` rejected cleanly (`400`).
  - Athletics: `12.8s → 12.2s` computes `4.69%` improvement (`lower_is_better`); cross-event comparisons blocked.
  - Talent Discovery Score: `(80, 90, 70) → 81.0`; missing components yield `null`/`"Unavailable"` rather than silent `0`.
  - Unverified records never reduce measured athletic ability scores (`performanceScore` unchanged; only `confidence` updates).
  - Model Card (`MethodologyPage` & `SettingsPage`) explicitly labels real-world accuracy as `Unavailable` and never claims fabricated `92%` accuracy.
- **Defect Found & Fixed:**
  1. **`NameError: name 'm' is not defined`** in `ai-service/app/scoring/engine.py` — fixed to `mdef["weight"]` and updated Pydantic V2 `SettingsConfigDict` in `ai-service/app/config.py`.
- **Pass 3 Status:** **Passed**.

### PASS 4 — Security, Privacy, and Failure Handling
- **Commands Executed:**
  - `npm --prefix backend audit --audit-level=high; npm --prefix frontend audit --audit-level=high`
  - Security integration tests in `backend/tests/api.test.ts` and `ai-service/tests/test_scoring_and_metrics.py`
- **Defects Found & Fixed:**
  1. Upgraded `multer` to `^2.0.2` and removed unused `swagger-jsdoc` (`backend/package.json`).
- **Verified Controls:**
  - Admin registration blocked publicly (`400`); under-18 DOB blocked (`403`).
  - Refresh token rotation & reuse detection revokes token family (`401`).
  - Self-verification blocked (`403 SELF_VERIFICATION_FORBIDDEN`); pending coaches blocked (`403`).
  - MIME-spoofed and path-traversal uploads rejected (`400`).
  - Internal AI endpoints enforce `X-AI-Secret` (`401` if missing).
- **Remaining Dependency Advisories (Documented):**
  - `npm audit --audit-level=high` reports 9 advisories in `backend` (including transitive `mongodb` under `mongoose@8`, `zod@3`, `tinypool`, `csv-parse`, `mongodb-memory-server`) and 7 in `frontend` (including `vitest`/`tinypool`, `ws` under `socket.io-client`, and `zod@3`), all requiring breaking major-version bumps (`mongoose@9`, `zod@4`, `vitest@5`, `socket.io-client@4.2`).
- **Pass 4 Status:** **Passed (no unresolved application-layer critical/high security flaws)**.

### PASS 5 — UI/UX, Performance, Responsiveness, and Final Regression
- **Commands Executed:**
  - `npx playwright test --reporter=list` (with Chromium desktop `1440x900` and mobile `390x844` screenshots in `test-results/`)
  - Direct visual inspection of screenshots: `blueprint-landing-desktop.png`, `blueprint-athlete-dashboard-chromium-desktop.png`, `blueprint-athlete-dashboard-mobile-390.png`, `blueprint-evaluation-chromium-desktop.png`, `blueprint-report-chromium-desktop.png`, `blueprint-discovery-light-chromium-desktop.png`, `blueprint-organization-chromium-desktop.png`, and `blueprint-admin-chromium-desktop.png`.
- **Defects Found & Fixed During Screenshot Inspection:**
  1. **Light/Dark Theme Transition Delay & Filter Input Contrast (`Primitives.tsx`, `DiscoveryAndComparePage.tsx`):** Removed `transition-colors` on `Card` (which caused partial fade mismatch during instant theme switches) and added explicit light/dark text colors (`text-[#15283B] dark:text-[#EAF1FA]`) on filter inputs/selects. Verified pure light-mode card rendering in `blueprint-discovery-light-chromium-desktop.png`.
  2. **Admin Health Badge Initial Flash (`VerificationAndAdminPages.tsx`):** Added `Checking...` loading state while `healthQuery.isLoading` is pending so `DB: Offline` does not flash prior to the first `/admin/system-health` response.
  3. **Evaluation Bar Chart Tick Label Suppression (`EvaluationDetailPage.tsx`):** Added `interval={0}` and clean label truncation so metric axis labels display consistently.
  4. **Avatar Initials Suffix Bug (`DashboardLayout.tsx`):** Stripped parenthetical demo tags (`(Demo)`) before computing initials (`Arjun Swain (Demo)` now displays `AS` rather than `A(`).
  5. **Duplicate Organization/Admin Sidebar Highlights (`DashboardLayout.tsx`):** Removed duplicate `/organization/dashboard` and `/admin/dashboard` entries so only one workspace nav item highlights actively.
- **Pass 5 Status:** **Passed**.

---

## Unexecuted Checks & Environment Blockers

1. **Full Docker Container Execution (`docker compose up`):**
   - **Blocker:** Docker Desktop Linux engine pipe (`//./pipe/dockerDesktopLinuxEngine`) was not running on the host Windows environment.
   - **Verified Instead:** Validated `docker-compose.yml` syntax via `docker compose config -q` and executed all three runtime services natively (`uvicorn` on `:8000`, Express backend + `mongodb-memory-server` on `:4000`, Vite frontend on `:5173`).
   - **Exact Verification Command:** `docker compose up --build` (once Docker Desktop is started).
2. **Firefox & WebKit Playwright Browsers:**
   - **Blocker:** Only Playwright Chromium (`chromium-1259`) is installed on this host.
   - **Exact Verification Command:** `npx playwright install firefox webkit; npx playwright test --project=firefox --project=webkit` (after adding Firefox/WebKit projects in `playwright.config.ts`).

---

## Final Release Readiness Status

**Ready for Academic & Controlled Local Demonstration.** All 23 Visual Blueprint screens, 4 sports (`Cricket`, `Football`, `Basketball`, `Athletics`), 5 user roles (`Athlete`, `Coach`, `Scout`, `Organization`, `Admin`), authentication/RBAC, deterministic explainable AI scoring, ML/SHAP model pipeline, OpenCV running-form pose analysis, 5-tier evidence verification, athlete discovery/comparisons, consent-gated messaging, PDF scouting reports, and mobile/desktop dark & light responsive layouts are integrated and verified by automated tests (`11/11` Pytest, `5/5` Backend Supertest, `3/3` Frontend Vitest, `8/8` Playwright Chromium E2E). Production deployment requires setting `USE_IN_MEMORY_DB=false`, `ENABLE_DEMO_ACCOUNTS=false`, `ALLOW_DEMO_SEED=false`, provisioning external MongoDB/Redis/S3, and rotating all secrets.
