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
| **9** | Cloud Kitchen Marketplace (leader feedback) | 7 | 1 week | Browse kitchens → cart → place order → track status end-to-end |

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
| 6.8 | Frontend: week grid (7×3), recipe picker modal (click-to-add), servings control, complete checkbox; grocery checklist with progress bar — per [DESIGN.md §5.5](DESIGN.md); DnD = P8 only | E, F UI | ✅ `PlannerPage` (desktop grid + mobile day cards), `RecipePicker` (Search\|Favorites), grocery sidebar w/ terracotta progress bar, `lib/planner.ts` — *later ROUND 2 redesign (Dec 2026): 96px cells + meal-label column, stepper removed (display-only), origins → tooltip, grocery card rebuilt with grouped categories/exports/clear, nutrition summary bar* |

**DoD:** plan 3 days of meals → generate list → quantities correct (verified by hand) → checks persist → regenerate keeps manual items.

**Status: ✅ passed** — 39/39 checks (`apps/api/dod6-test.mjs`: Flour 700 g = 250+250+200 hand-verified, Sugar 2 tbsp; regen keeps MANUAL Olive Oil; self-cleaning), gate green (lint, typecheck, 87 unit, 91 e2e). *(Commit 7.)*

---

### Phase 7 — Polish, Seed, Test, Deploy

| # | Task | Notes |
|---|---|---|
| 7.1 | Full seed script (SCHEMA §9 counts) | ✅ **done** — idempotent (recipe upsert, demo-user upsert, demo ratings pinned `2026-01-01`), root `pnpm seed` |
| 7.2 | Home feed + empty states + loading skeletons | ✅ **done** — HomePage sections, `Skeleton`s, empty-state copy, testimonials row (D9) |
| 7.3 | Error handling pass: 401 interceptor, toast notifications, 404 pages | ✅ **done** — NFR-10 (`Toast`, `NotFoundPage`, session-expired flow) |
| 7.4 | Responsive pass at 375px / 768px / 1440px | 🔄 mobile overflow + key-page responsive fixes shipped; final three-breakpoint sweep unverified |
| 7.4b | **Design QA pass** — run full [DESIGN.md §11 checklist](DESIGN.md): token-only colors, font pairing, 8px spacing, radius band, states, contrast, hover/focus | 🔄 ROUND 2 planner pass done; full checklist sweep open |
| 7.5 | Global throttler, security review (ownership on every mutation) | ✅ **done** — global 100/min, auth 10/min, refresh 30/min; ownership 403s covered in phase gates |
| 7.6 | Backend coverage ≥ 60% on services; fix gaps | 🔄 200 unit tests green (151 API + 49 web, latest run); e2e suite last recorded at 144; coverage % not yet measured vs 60% target |
| 7.7 | Deploy: API (Render) + web (Vercel) + managed Postgres; run migrations on deploy | ✅ **done** — web live on Vercel, API on Render with managed Postgres; migrations run before API startup; TECH §10 |
| 7.8 | Demo rehearsal using FEATURES.md demo script (11 steps) | ⬜ open — acceptance SRS §9 |
| 7.9 | **AI Kitchen Assistant** (leader feedback, FEATURES C6 / SRS FR-8) | ✅ **done** — `POST /ai/kitchen` (Gemini via `@nestjs/ai` + deterministic fallback), `/ai` page, hero/search/nav entry points |
| 7.10 | **Curated Indian collection + quantity/planner fixes** (Dec 2026) | ✅ **done** — 75 Indian dishes (25 breakfast / 25 lunch / 25 dinner) with licensed Wikimedia Commons covers + `docs/IMAGE_CREDITS.md`; 1–12 servings & shared `formatQuantity` helper; slot-category-filtered planner picker + varied 21-dish seeded demo plans + seeded social activity; gate 144 unit + 125 e2e green |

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

### Phase 9 — Cloud Kitchen Marketplace *(leader feedback, 2-week push — Week B)* ✅

**Goal:** make the site feel as alive as Zomato — order real food from seeded cloud kitchens.

| # | Task | Notes | Status |
|---|---|---|---|
| 9.1 | Schema: `Kitchen`, `Dish`, `Order`, `OrderItem` + `OrderStatus` enum, migration, seed 2 kitchens (`demo_chef`, `demo_baker`) | SCHEMA §4.21–4.24 | ✅ done — migration `20261219073000_cloud_kitchen` applied via `migrate deploy` (no data loss); seed 2 kitchens / 11 dishes / 1 sample order (`seed_order_1`, PREPARING, ₹372) |
| 9.2 | `order-state.ts` pure transition machine + `kitchens/` module (list/detail/menu, `mine`) | FR-9.1–9.2 | ✅ done — `GET /kitchens`, `GET /kitchens/mine`, `GET /kitchens/:slug`; 8 unit tests in `order-state.spec.ts`; dish CRUD shipped in 9.7 (cut ③ not taken) |
| 9.3 | `orders/` module: place order (COD, snapshots), status transitions, owner + customer views | FR-9.3–9.9 | ✅ done — `POST /orders`, `GET /orders`, `GET /orders/:id`, `PATCH /orders/:id/status`, `GET /kitchen/orders`; guarded transitions + `ADMIN` actor (9.7 + admin moderation 9.9); 38 e2e in `marketplace.e2e-spec.ts` incl. reviews/moderation |
| 9.4 | Web: `/kitchens` browse, `/kitchens/:slug` menu + cart, COD checkout, `/orders` list, `/orders/:id` status stepper (10 s polling) | DESIGN §5.8 | ✅ done — `KitchensPage`, `KitchenDetailPage` (category-grouped menu, sticky cart, `CheckoutModal` structured address, `key={slug}` remount), `OrdersPage` (15 s), `OrderDetailPage` (6-node stepper + timestamps + timeline, 10 s stops at terminal); home "Cloud kitchens" section, NavBar pill, account menu entries |
| 9.5 | Web: `/kitchen` owner dashboard (my kitchens, incoming orders, advance status) | FR-9.9 | ✅ done — `KitchenDashboardPage` (10 s polling, role-aware status buttons, open/close kitchen toggle, `DishManager` menu editor, non-owner empty state) |
| 9.6 | Tests + docs (SRS/FEATURES/SCHEMA/DESIGN/ROADMAP/README) + full gate | — | ✅ done — SRS FR-9, FEATURES Group M + demo steps, SCHEMA §4.21–4.27, DESIGN §5.8/§5.9/§6/§8, TECH_STACK, README; gate green: lint, typecheck, 159 unit (136 API + 23 web), 144 e2e (9 files); live DB intact |
| 9.7 | Marketplace end-to-end upgrade ("like Zomato"): structured + saved addresses, dish categories, dish CRUD + image upload, owner/admin menu management, admin panel, status timeline | DESIGN §5.8, FR-9 | ✅ done — migration `20261221000000_marketplace_addresses_admin` applied via `migrate deploy` (no reset); `/addresses` API + page; `CheckoutModal` saved-address picker; `PATCH /kitchens/:id` + dish CRUD + `POST …/dishes/image`; `AdminGuard` + `GET /admin/kitchens` + `GET /admin/orders` + `/admin` page; `demo_admin` seed; `OrderStatusEvent` history; `address.spec.ts` (7 web tests) + expanded marketplace e2e (38) + order-state (8) |
| 9.8 | Self-service cloud kitchen onboarding: any signed-in user opens their own kitchen with a unique slug + cover upload; starts `PENDING` and closed; owner can prepare menu/profile and resubmit after rejection; admin approves/rejects | FR-9.13–9.14, DESIGN §5.8 | ✅ done — `POST /kitchens` + `POST /kitchens/image` (auth, DTO validation, unique slug generator); `OpenKitchenModal` wired into `/kitchen` empty state + "Open another kitchen" + edit/resubmit; `/kitchens` "Run a home kitchen?" CTA; moderation flow covered in marketplace e2e (38 total) |
| 9.9 | Admin moderation, user management & analytics: kitchen approve/reject with notes, user list/search + role/ban controls, refresh-token revocation, summary stats | FR-9.12, FR-9.14–9.16, DESIGN §5.8 | ✅ done — migration `20261221010000_admin_moderation` (`KitchenStatus`, kitchen review fields, user ban fields) via `migrate deploy` (no reset); `reviewKitchen` + `GET/PATCH /admin/users` + role/ban guardrails + `GET /admin/stats`; ban blocks login/JWT/refresh; blocked ordering/opening for non-approved kitchens; `AdminDashboardPage` 6 cards + kitchen moderation + users search/role/ban; API 136 unit + 144 e2e (marketplace 38); docs updated |
| 9.10 | Verified dish reviews, owner replies & moderation queue: delivered-order reviews, public dish ratings/recent reviews, owner reply/edit, admin hide/restore + `DISH_REVIEW` reports triage, automatic dish flagging | FR-9.17–9.21, DESIGN §5.9 | ✅ done — migrations `20261222090000_dish_reviews_moderation` + `20261222091000_dish_review_replies` applied via `migrate deploy`; `ReviewsModule` (`POST /orders/:orderId/reviews`, `PATCH /reviews/:reviewId/reply`), admin review/report endpoints, auto-flag refresh in reviews/social, UI on `/kitchens/:slug`, `/orders/:id`, `/kitchen`, `/admin`; 159 unit + 144 e2e (marketplace 38); docs updated |

**Cut list if behind schedule:** ① owner dashboard → read-only orders *(not needed — shipped)*, ② order polling → manual refresh *(not needed — shipped)*, ③ kitchen/dish create-edit endpoints → seed-only kitchens *(not taken — shipped in 9.7)*, ④ "AI why" line → template text *(unchanged from Phase 7)*, ⑤ AI cache/usage logging *(unchanged)*. Self-service kitchen onboarding was added after 9.7 (9.8), followed by admin moderation/user management/stats (9.9).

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
**Dec 2026 leader-feedback push (2 weeks):** Week A = AI Kitchen Assistant (7.9 / C6) ✅ · Week B = Cloud Kitchen Marketplace (P9) ✅.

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
| Post-P6 hardening (Dec 2026) | ✅ refresh reuse-grace + client single-flight, rate-limit tiers, testimonials feed (D9), planner/grocery ROUND 2 redesign, idempotent seed, 95 unit + 92 e2e gate |
| 7 — Polish, Seed, Test, Deploy | 🔄 in progress — 7.1/7.2/7.3/7.5/7.7/7.9/7.10 ✅, 7.4/7.4b/7.6 🔄, 7.8 ⬜ |
| 9 — Cloud Kitchen Marketplace (leader feedback) | ✅ complete — 9.1–9.10 (schema + seed, `kitchens/` + `orders/` + `addresses/` + `admin/` + `reviews/` API, structured addresses + address book, category menus, dish CRUD + upload, self-service kitchen onboarding with admin approval, admin moderation + user management + stats, verified dish reviews/owner replies/auto-flags + reports queue, status timeline, customer/owner/admin web flows, docs, full gate 159 unit + 144 e2e) |
| Post-9 polish (SEO + reliability) | ✅ complete — SEO metadata, favicon/OG assets, structured data, sitemap/robots, social fixes, mobile responsive fixes; deployed |

**Next up:**
1. Leader-feedback pushes are complete: Week A AI Kitchen Assistant (7.9 / C6) ✅, Week B Cloud Kitchen Marketplace (9.1–9.10 incl. Zomato-like upgrade, self-service onboarding + approval, admin moderation/users/stats, verified dish reviews/replies/moderation) ✅, and the curated Indian collection + quantity/planner fixes (7.10) ✅.
2. Still open from Phase 7: final responsive/DESIGN §11 QA sweeps (7.4/7.4b), coverage measurement (7.6), demo rehearsal (7.8).
3. Optional Phase 8 features (H4 cooking mode, H1 AI generator) only if time allows before the viva.

---

*End of roadmap. Keep this file updated as phases complete (flip statuses in §3 tables).*
