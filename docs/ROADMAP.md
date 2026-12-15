# Development Roadmap & Work Breakdown

**Project:** RecipeHub · **Solo developer · 8–12 weeks**  
**Companion docs:** [SRS.md](SRS.md) · [FEATURES.md](FEATURES.md) · [SCHEMA.md](SCHEMA.md) · [TECH_STACK.md](TECH_STACK.md) · [DESIGN.md](DESIGN.md)

---

## 1. Strategy

**Build order principle:** *every phase ships something demoable, and later phases depend only on earlier ones.*

```
Docs ──► Scaffold ──► Auth ──► Recipes ──► Search ──► Social ──► Planner+Grocery ──► Polish ──► (AI optional)
                      (P2)      (P3)       (P4)       (P5)          (P6)             (P7)         (P8)
```

- **No parallel tracks** (solo dev) — but within each phase, backend → seed → frontend → tests is the micro-order.
- **Hard dependency:** Search needs recipe+ingredient data (P3/P4). Social needs auth+recipes. Planner needs recipes. Grocery needs planner.
- **Buffer:** 8 weeks = minimum viable (P0–P6 + thin P7). 12 weeks = P0–P7 polished + one P8 feature.

---

## 2. Phase Overview

| Phase | Name | Depends on | Est. effort | Demoable outcome |
|---|---|---|---|---|
| **0** | Documentation | — | 2–3 days | This doc set |
| **1** | Scaffold & infrastructure | 0 | 2–3 days | Empty apps running, DB migrated, health check green |
| **2** | Authentication & profiles | 1 | 1 week | Register → logout → login → edit profile works end-to-end |
| **3** | Recipe CRUD & images | 2 | 1.5–2 weeks | Full recipe lifecycle in UI with photos |
| **4** | Ingredient search ★ | 3 | 1 week | "What's in My Kitchen?" returns ranked matches |
| **5** | Social features | 3 | 1.5 weeks | Like, comment, rate, follow, I-tried flows live |
| **6** | Meal planner + grocery | 3 (+5 ideal) | 1–1.5 weeks | Weekly grid + generated shopping list |
| **7** | Polish, seed, test, deploy | 2–6 | 1 week | Viva-ready demo on public URL |
| **8** | Advanced / AI (optional) | 7 | as time allows | One standout feature (H4 or H1 recommended) |

**Total core (P0–P7): ~8–10 weeks.**

---

## 3. Detailed Work Breakdown

### Phase 0 — Documentation ✅ *(this task)*

| # | Task | Output | Status |
|---|---|---|---|
| 0.1 | Project README (overview, index) | `README.md` | ✅ |
| 0.2 | SRS (actors, use cases, FR/NFR) | `docs/SRS.md` | ✅ |
| 0.3 | Feature specification | `docs/FEATURES.md` | ✅ |
| 0.4 | Schema design | `docs/SCHEMA.md` | ✅ |
| 0.5 | Tech stack rationale | `docs/TECH_STACK.md` | ✅ |
| 0.6 | Roadmap (this file) | `docs/ROADMAP.md` | ✅ |

**DoD:** all 6 files written, cross-links valid, reviewed by you.

---

### Phase 1 — Scaffold & Infrastructure ✅ *(committed: `ab1f372`)*

| # | Task | Notes |
|---|---|---|
| 1.1 | Init git repo + `.gitignore`, `.env.example`, `.prettierrc` | |
| 1.2 | pnpm workspace root (`pnpm-workspace.yaml`, root `package.json`) | |
| 1.3 | `docker-compose.yml` → `postgres:16` with volume + healthcheck | `docker compose up -d` |
| 1.4 | Create `apps/api` via `nest new` | TS strict, ESLint |
| 1.5 | Create `apps/web` via `npm create vite@latest` (react-ts) | Tailwind wired; **design tokens + Google Fonts per [DESIGN.md §9](DESIGN.md)** in same task |
| 1.5b | Design primitives: Button, RecipeCard skeleton, EmptyState, Skeleton, PillNav, SearchBar built with tokens | unblocks all page work (DESIGN §6) |
| 1.6 | Prisma init in api: `schema.prisma`, `DATABASE_URL`, first migration `init` | includes `pg_trgm` extension |
| 1.7 | Global API plumbing: exception filter (error envelope), validation pipe (whitelist), `/health` endpoint, CORS, helmet, Swagger at `/api/docs` | SRS G2, G6, G7 |
| 1.8 | React app shell: router, layout (nav + outlet), axios/fetch client with 401→refresh interceptor stub, TanStack Query provider | |
| 1.9 | CI-less quality: `pnpm lint`, `pnpm typecheck` scripts at root | |

**DoD:** `docker compose up -d && pnpm dev` runs both apps; `GET /api/v1/health` → `{ status:"ok", db:"ok" }`; Swagger loads; `pnpm lint` passes; **tokens/fonts render (cream bg, Playfair headings) and design primitives story-able**.

---

### Phase 2 — Authentication & Profiles ✅

**Order:** schema (users, refresh_tokens) → auth module → users module → tests → frontend pages.

| # | Task | Covers | Status |
|---|---|---|---|
| 2.1 | Write Prisma models: `User`, `RefreshToken` (+ enums `Role`, `Follow`) | SCHEMA 4.1–4.2 | ✅ |
| 2.2 | `AuthModule`: register, login, refresh (rotation), logout | A1–A4, FR-1.1–1.4 | ✅ |
| 2.3 | scrypt hashing (`@nestjs/authentication`), access JWT strategy, refresh cookie handling (httpOnly, SameSite) | NFR-1 | ✅ |
| 2.4 | Global bearer guard + `@Public()` / `@Authenticate({ optional: true })` for open routes | FR-1.5 | ✅ |
| 2.5 | `UsersModule`: `GET /users/:username`, `PATCH /users/me` | A5, FR-1.6 | ✅ |
| 2.6 | Avatar upload (**Cloudinary stubbed** → local `/uploads/avatars/`) | A6, FR-1.7 | ✅ |
| 2.7 | Follow/unfollow endpoints + counts (moved here from P5 — profile needs them) | A7, FR-1.8 | ✅ |
| 2.8 | Throttler on auth routes (10/min) | NFR-3 | ✅ |
| 2.9 | Backend tests: register/login/refresh/logout e2e, guard behavior (15 unit + 10 e2e) | NFR-9 | ✅ |
| 2.10 | Frontend: login/register pages, auth store (Zustand), protected routes, profile page (view/edit/avatar), follow button — follows [DESIGN.md](DESIGN.md) | | ✅ |

**DoD:** two-browser test — register A & B, A follows B, profile updates persist, expired access token recovers via refresh, logout invalidates session. Tests green.

**Status: ✅ passed** — 16/16 DoD checks (`dod-test.mjs`: 2 cookie-jar "browsers"), quality gate green (lint, typecheck, 15 unit, 10 e2e), live login verified in browser. *(Committed as Commit 2.)*

---

### Phase 3 — Recipe CRUD & Images ✅

**Order:** catalog tables (categories, cuisines, ingredients) → recipe model → recipes module → seed skeleton → frontend.

| # | Task | Covers | Status |
|---|---|---|---|
| 3.1 | Prisma models: `Category`, `Cuisine`, `Ingredient`, `IngredientAlias`, `Recipe`, `RecipeIngredient`, `Instruction` | SCHEMA 4.3–4.9 | ✅ |
| 3.2 | Migration + seed: categories, cuisines, ≥ 150 ingredients + aliases | C5, SCHEMA 9 | ✅ (183 ingredients + 154 aliases, 6 demo recipes) |
| 3.3 | `RecipesModule`: create (transaction, slug gen), update (owner-only), soft-delete | B1–B3, FR-2.1–2.5, 2.8 | ✅ |
| 3.4 | List endpoint: pagination, sort (newest/popular/rating), visibility filter | B4, FR-2.6, G1 | ✅ |
| 3.5 | Detail by slug: full payload + viewer flags | B5 | ✅ |
| 3.6 | My-recipes endpoint (public + private) | B7 | ✅ |
| 3.7 | Cover image signed upload | FR-2.9 | ✅ (local `/uploads/covers/`, same pattern as avatars) |
| 3.8 | Ingredients typeahead `GET /ingredients?q=` | C5 | ✅ (name + alias matches) |
| 3.9 | Tests: ownership 403, transaction rollback, slug uniqueness, pagination | NFR-9 | ✅ (26 unit + 24 e2e) |
| 3.10 | Frontend: **Home/Discover first** (editorial hero, sections — DESIGN §5.1), then recipe list, detail page, create/edit form (dynamic ingredient rows + instruction steps), my-recipes, private badge — all per [DESIGN.md](DESIGN.md) | | ✅ |

**DoD:** logged-in user creates a recipe with photo + 5 ingredients + 4 steps; second user sees it in list; only author can edit; private recipe hidden from second user.

**Status: ✅ passed** — 36/36 DoD checks (`dod3-test.mjs`: 2 cookie-jar "browsers"), quality gate green (lint, typecheck, 26 unit, 24 e2e), SPA routes verified live. *(Committed as Commits 3–4: backend `9c5b8b1`, frontend + docs.)*

---

### Phase 4 — Smart Ingredient Search ★ ✅ *(core differentiator)*

| # | Task | Covers | Status |
|---|---|---|---|
| 4.1 | Match calculator service (pure fn): percent, matched, missing, staple handling | FR-3.3–3.4, NFR-9 unit tests | ✅ `src/search/match.ts` + 8 unit tests |
| 4.2 | Alias normalization service: input → ingredientIds (exact → alias → trigram fallback) | FR-3.2, 3.9 | ✅ resolver (id → name → alias → `similarity()`) + 6 unit tests |
| 4.3 | `SearchModule`: `POST /search/ingredients` (candidate query → score → sort → paginate) | FR-3.1, 3.5–3.6 | ✅ sort: match/time/rating, `allowZero` opt-in |
| 4.4 | Filters: maxTotalTime, veg, cuisine, category composed in query | FR-3.7 | ✅ composed in SQL, AND logic (works with both search types) |
| 4.5 | Text search `GET /search?q=` (tsvector + trigram) | FR-3.8 | ✅ ts_rank first, trigram/ILIKE fallback for typos |
| 4.6 | Unit tests: scoring edge cases (all staples, zero match, alias forms, partial match) | | ✅ 20 new unit tests (46 total) |
| 4.7 | Frontend: "What's in My Kitchen?" page — chip input w/ typeahead, filter bar, result cards (match %, missing chips), empty states — per [DESIGN.md §5.2](DESIGN.md) | C1–C4 | ✅ `SearchPage.tsx` rewrite; home search bar wired to `?q=` |

**DoD:** with seed data, searching `potato, onion, tomato, rice` returns ≥ 5 recipes with correct %, missing lists verified by hand against `recipe_ingredients`. p95 < 500 ms locally.

**Status: ✅ passed** — 36/36 checks (`apps/api/dod4-test.mjs`, seed extended to 10 recipes → 8 matches), gate green (lint, typecheck, 46 unit, 36 e2e), p95 = 38.6 ms, typeahead 39.9 ms. *(Commit 5.)*

---

### Phase 5 — Social Features ★ ✅

**Order:** join tables + counters → per-feature endpoints → frontend widgets.

| # | Task | Covers | Status |
|---|---|---|---|
| 5.1 | Prisma: `Like`, `Favorite`, `Rating`, `Comment`, `CookedAttempt`, `Report` (`Follow` done in P2) | SCHEMA 4.10–4.15, 4.20 | ✅ 2 migrations (`20261215053901_social_features`, `20261215054135_rating_check_and_trgm_restore` — restored trgm index + stars CHECK) |
| 5.2 | Like/unlike + `likeCount` transactional update | D1, FR-4.1 | ✅ idempotent (`skipDuplicates`), `viewerHasLiked` on detail |
| 5.3 | Favorites toggle + list | D4, FR-4.6 | ✅ `viewerHasFavorite` + paginated `GET /users/me/favorites` |
| 5.4 | Ratings upsert + weighted score util + counters | D3, FR-4.4–4.5 | ✅ `common/weighted-score.ts` (m=5, C=3.5) shared by list + search sorts; `viewerRating` |
| 5.5 | Comments CRUD + 1-level replies + `commentCount` | D2, FR-4.2–4.3 | ✅ soft-delete tombstone "[deleted]", ownership 403, reply-to-reply 400 |
| 5.6 | Following feed (follow/unfollow done in P2) | D5, FR-4.7 | ✅ `GET /feed/following` raw SQL, public-only + dedupe |
| 5.7 | Cooked attempts (photo upload) | D6, FR-4.8 | ✅ multipart ≤5 MB (jpeg/png/webp) → `/uploads/attempts`, delete unlinks file |
| 5.8 | Report endpoint (unique per target) | D8, FR-4.10 | ✅ duplicate → `409`, response never discloses reporter |
| 5.9 | Share route `/recipes/:slug` public rendering | D7, FR-4.9 | ✅ guest detail (Phase 3) + like/save/review guarded → `/login` |
| 5.10 | Tests: duplicate like idempotency, rating math, comment ownership, self-follow blocked | NFR-9 | ✅ 25 new unit (71 total) + 29 social e2e (65 total) |
| 5.11 | Frontend: like/save buttons, comment thread, star widget, follow button, attempts gallery, report modal, following feed page — per [DESIGN.md](DESIGN.md) | | ✅ `ReviewsSection`, `AttemptsSection`, shared `Modal`/`FollowButton`/`ReportModal`, Community feed (Following/Discover), profile tabs, NavBar notification bell |

**DoD:** user B likes + comments + rates A's recipe; counters update; A sees activity on login; attempts photo shows in detail gallery.

**Status: ✅ passed** — 31/31 checks (`apps/api/dod5-test.mjs`: cooks A & B against the live server), gate green (lint, typecheck, 71 unit, 65 e2e). *(Commit 6.)*

---

### Phase 6 — Meal Planner + Grocery List ★ ✅

| # | Task | Covers | Status |
|---|---|---|---|
| 6.1 | Prisma: `MealPlan`, `MealEntry`, `GroceryList`, `GroceryItem` | SCHEMA 4.16–4.19 | ✅ migration `20261215080319_meal_planner` + enums `MealSlot`, `GroceryItemSource` |
| 6.2 | Meal plan auto-create/get for `weekStart` (Monday normalize) | E1, FR-5.1 | ✅ `src/common/week.ts` UTC date-only helpers; GET/POST both get-or-create |
| 6.3 | Entry upsert (`PUT`), delete, complete toggle + unique (plan,date,slot) | E2–E3, FR-5.2–5.5 | ✅ compound unique `mealPlanId_date_slot`; in-week `400`, recipe visibility `404`, servings 1–20 `422`, owner `403` |
| 6.4 | History list (12 weeks) | E4, FR-5.6 | ✅ `GET /meal-plans` → summaries with entry/completed counts |
| 6.5 | Grocery generation service: scale by servings → group → unit-merge map → transactional replace | F1–F2, FR-6.1–6.2, 6.6 | ✅ `grocery/unit-merge.ts` (families mass/volume/us/count/free), friendly display (kg/l/cup/tbsp/tsp), MANUAL rows kept, origins computed at read time |
| 6.6 | Item check/uncheck, manual add/remove (preserve MANUAL on regen) | F3, FR-6.3–6.5 | ✅ `PATCH /grocery-items/:id`, manual add/delete, `GET ?weekStart=` `404` when not generated |
| 6.7 | Unit tests: unit merge (500g+500g→1kg), incompatible units stay split, serving scaling math | NFR-9 | ✅ 16 new unit (`week.spec.ts`, `unit-merge.spec.ts` — 87 total) + 26 planner e2e (91 total) |
| 6.8 | Frontend: week grid (7×3), recipe picker modal (click-to-add), servings control, complete checkbox; grocery checklist with progress bar — per [DESIGN.md §5.5](DESIGN.md); DnD = P8 only | E, F UI | ✅ `PlannerPage` (desktop grid + mobile day cards), `RecipePicker` (Search\|Favorites), servings stepper, grocery sidebar w/ terracotta progress bar, `lib/planner.ts` |

**DoD:** plan 3 days of meals → generate list → quantities correct (verified by hand) → checks persist → regenerate keeps manual items.

**Status: ✅ passed** — 39/39 checks (`apps/api/dod6-test.mjs`: Flour 700 g = 250+250+200 hand-verified, Sugar 2 tbsp; regen keeps MANUAL Olive Oil; self-cleaning), gate green (lint, typecheck, 87 unit, 91 e2e). *(Commit 7.)*

---

### Phase 7 — Polish, Seed, Test, Deploy

| # | Task | Notes |
|---|---|---|
| 7.1 | Full seed script (SCHEMA §9 counts) | required for demo/viva |
| 7.2 | Home feed + empty states + loading skeletons | |
| 7.3 | Error handling pass: 401 interceptor, toast notifications, 404 pages | NFR-10 |
| 7.4 | Responsive pass at 375px / 768px / 1440px | NFR-6–7 |
| 7.4b | **Design QA pass** — run full [DESIGN.md §11 checklist](DESIGN.md): token-only colors, font pairing, 8px spacing, radius band, states, contrast, hover/focus | binding design contract |
| 7.5 | Global throttler, security review (ownership on every mutation) | NFR-3 |
| 7.6 | Backend coverage ≥ 60% on services; fix gaps | NFR-9 |
| 7.7 | Deploy: API (Render) + web (Vercel) + managed Postgres; run migrations on deploy | TECH §10 |
| 7.8 | Demo rehearsal using FEATURES.md demo script (9 steps) | acceptance SRS §9 |

**DoD:** fresh clone → `docker compose up && pnpm install && pnpm seed && pnpm dev` works; public URL live; demo script runs end-to-end without console errors.

---

### Phase 8 — Advanced / Optional *(pick ≤ 2)*

**Recommended priority:** **H4 Smart cooking mode** (frontend-only, high demo wow) → **H1 AI recipe generator** (needs API key) → H3 nutrition → H6 Google login → H5 Hindi → others.

| Feature | Effort | Depends |
|---|---|---|
| H4 Cooking mode | 1–2 days | P3 only |
| H1 AI generator | 2–3 days | P3 + Gemini/OpenAI key |
| H3 Nutrition | 3–5 days | data source research |
| H6 Google OAuth | 1–2 days | P2 |
| H5 Hindi i18n | 2–3 days | P7 strings extraction |
| H2 Image recognition | 3–5 days | vision API key |
| H7 Socket.IO | 3–5 days | P5 |
| H8 Admin UI | 2–3 days | D8 |

---

## 4. Week-by-Week Schedule (8-week core plan)

| Week | Focus | Exit checkpoint |
|---|---|---|
| 1 | P0 docs + P1 scaffold | health check green, lint passes |
| 2 | P2 auth backend + frontend | e2e auth tests pass |
| 3 | P3 recipe models + CRUD backend | recipe API complete |
| 4 | P3 recipe frontend + images | recipe lifecycle demoable |
| 5 | P4 search engine + UI ★ | ingredient demo works |
| 6 | P5 social backend + frontend | like/comment/rate/follow live |
| 7 | P6 planner + grocery | full core loop demoable |
| 8 | P7 polish + seed + tests + deploy | viva-ready |

**10-week stretch:** add 1 buffer week after Week 5 (search quality) and Week 8 (deploy issues).  
**12-week stretch:** Weeks 9–10 = P7 polish + one P8 feature (H4 + H1).

---

## 5. Dependency Map

```
P1 scaffold
 └── P2 auth
      └── P3 recipes ◄── seed catalog (ingredients/categories)
           ├── P4 search      (needs ingredients + recipes)
           ├── P5 social      (needs users + recipes)
           │    └── P6 planner (needs recipes; feed/social nice-to-have)
           │         └── P7 polish/deploy
           └── P7 polish/deploy
                └── P8 advanced (per-feature deps in §3 P8)
```

**Critical path:** P1 → P2 → P3 → P4 → P7.  
**Slack available:** P5 can slip one week without breaking P6 if planner uses raw recipe picker (not favorites).

---

## 6. Definition of Done (global checklist)

A phase is "done" when:

- [ ] All FRs for that phase implemented and manually exercised
- [ ] Backend: DTO validation, ownership/role guards, error envelope
- [ ] Tests for that phase's risky logic written and passing
- [ ] `pnpm lint && pnpm typecheck` clean
- [ ] Frontend: loading, empty, and error states handled
- [ ] UI follows [DESIGN.md](DESIGN.md) (tokens, typography, component specs)
- [ ] Features.md checkboxes for that phase updated
- [ ] Works in Chrome + one other browser at 375px width

---

## 7. Risk Register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Search quality poor (aliases insufficient) | High | High | Invest in seed aliases; fuzzy fallback; demo with well-seeded queries |
| Scope creep (AI features too early) | High | High | P8 strictly gated behind P7 DoD |
| Cloudinary quota/keys issues | Low | Medium | Fallback: local `multer` disk storage behind same interface |
| Solo burnout / lost weeks | Medium | High | 8-week core plan first; stretch goals only after P7 |
| Prisma migration mistakes | Medium | Medium | Never edit applied migrations; dev DB disposable |
| Deploy friction (Render free tier cold starts) | Medium | Low | Local Docker demo as primary; deploy as bonus |

---

## 8. Progress & Immediate Next Steps

| Phase | Status |
|---|---|
| 0 — Documentation | ✅ complete |
| 1 — Scaffold & infrastructure | ✅ complete (commit `ab1f372`) |
| 2 — Authentication & profiles | ✅ complete (DoD 16/16, gate green, Commit 2) |
| 3 — Recipe CRUD & images | ✅ complete (DoD 36/36, gate green, Commits 3–4) |
| 4 — Smart ingredient search | ✅ complete (DoD 36/36, gate green, Commit 5) |
| 5 — Social Features | ✅ complete (DoD 31/31, gate green, Commit 6) |
| 6 — Meal Planner + Grocery List | ✅ complete (DoD 39/39, gate green, Commit 7) |

**Next up (Phase 7 — Polish, Seed, Test, Deploy):**
1. Full seed script (SCHEMA §9 counts) + home feed/empty states/loading skeletons.
2. Error-handling pass (401 interceptor, toasts, 404 pages), responsive pass at 375/768/1440, DESIGN §11 QA checklist.
3. Backend coverage ≥ 60%, security review, deploy (Render + Vercel + managed Postgres), demo rehearsal.

---

*End of roadmap. Keep this file updated as phases complete (flip statuses in §3 tables).*
