# Features Specification

**Project:** RecipeHub  
**Companion docs:** [SRS.md](SRS.md) · [SCHEMA.md](SCHEMA.md) · [DESIGN.md](DESIGN.md) · [ROADMAP.md](ROADMAP.md)

> **UI contract:** every screen/component built for these features must follow **[DESIGN.md](DESIGN.md)** (Harvest & Sage palette, Playfair/DM Sans, component library, design QA checklist).

This document lists every feature with: **user story → API endpoints → acceptance criteria → build phase**.  
API base path: `/api/v1`. Auth header: `Authorization: Bearer <accessToken>` (except where marked public).

**Phase legend:** P1 scaffold · P2 auth · P3 recipes · P4 search · P5 social · P6 planner+grocery · P7 polish · P8 optional/advanced

---

## Feature Map

| Group | Features | Phase |
|---|---|---|
| A. Auth & Profiles | A1 Register, A2 Login, A3 Refresh, A4 Logout, A5 Profile view/edit, A6 Avatar, A7 Follow/Unfollow | P2 |
| B. Recipe Management | B1 Create, B2 Edit, B3 Delete, B4 List, B5 Detail, B6 Visibility, B7 My recipes | P3 |
| C. Smart Search | C1 Ingredient matching, C2 Match score + missing list, C3 Filters, C4 Text search, C5 Ingredient catalog, C6 AI kitchen assistant | P4 (C6 → P7 AI push) |
| D. Social | D1 Like, D2 Comment, D3 Rating, D4 Favorite, D5 Follow feed, D6 I-Tried, D7 Share link, D8 Report, D9 Testimonials feed | P5 |
| E. Meal Planner | E1 Week plan CRUD, E2 Add/replace meal, E3 Complete, E4 History | P6 |
| F. Grocery List | F1 Generate, F2 Aggregate + unit merge, F3 Check-off, F4 Manual items | P6 |
| G. Platform | G1 Pagination, G2 Error envelope, G3 Seed data, G4 Swagger, G5 Rate limiting | P1/P7 |
| M. Cloud Kitchen Marketplace | M1 Browse kitchens, M2 Kitchen menu, M3 Cart & COD checkout, M4 My orders, M5 Order tracking & cancellation, M6 Owner kitchen dashboard, M7 Saved addresses & structured checkout, M8 Menu management, M9 Admin panel, kitchen moderation & user management, M10 Open a cloud kitchen (self-service onboarding + approval), M11 Verified dish reviews, owner replies & moderation queue | P9 (leader feedback) |
| H. Advanced (optional) | H1 AI generator, H2 Image recognition, H3 Nutrition, H4 Cooking mode, H5 Multilingual | P8 |

---

## Group A — Authentication & Profiles *(Phase 2)*

### A1 · Register

**User story:** *As a visitor, I want to create an account with email and password so that I can save and share recipes.*

| | |
|---|---|
| Endpoint | `POST /api/v1/auth/register` |
| Body | `{ name, username, email, password }` |
| Returns | `201` → `{ accessToken, user }` (refresh token set as httpOnly cookie) |
| Validation | name 2–50 chars; username 3–30 `a-z0-9_` unique; email unique; password ≥ 8 chars, ≥1 letter, ≥1 number |
| Errors | `409` email/username already exists · `422` validation failed |

**Acceptance criteria:**
- [x] New user persisted with scrypt-hashed password (never plaintext in DB or logs)
- [x] Duplicate email/username rejected with 409
- [x] Response never contains `passwordHash`
- [x] On success user is logged in (cookies + token issued)

### A2 · Login

| | |
|---|---|
| Endpoint | `POST /api/v1/auth/login` |
| Body | `{ emailOrUsername, password }` |
| Returns | `200` → `{ accessToken, user }` + refresh cookie |
| Errors | `401` invalid credentials (same message for unknown user / wrong password) |

**Acceptance criteria:**
- [x] Works with either email or username
- [x] Wrong password → 401, no token issued
- [x] Access token TTL = 15 min (default; `JWT_ACCESS_TTL` env override)

### A3 · Refresh session

| | |
|---|---|
| Endpoint | `POST /api/v1/auth/refresh` |
| Body | none (reads refresh cookie) |
| Returns | `200` → `{ accessToken }` + rotated refresh cookie |

**Acceptance criteria:**
- [x] Returns new access token while refresh cookie valid (7 days)
- [x] Refresh token rotated on every use; old token invalidated
- [x] 30s reuse-grace window (`REFRESH_REUSE_GRACE_MS`, `0` in tests): a concurrent request presenting the just-rotated token receives the same new token instead of triggering reuse-detection revocation
- [x] Missing/expired/revoked cookie → `401`

### A4 · Logout

| | |
|---|---|
| Endpoint | `POST /api/v1/auth/logout` |
| Returns | `204`, clears refresh cookie, revokes token server-side |

**Acceptance criteria:**
- [x] Same refresh token cannot be reused after logout

### A5 · Profile view / edit

| | |
|---|---|
| Endpoint | `GET /api/v1/users/:username` (public) · `PATCH /api/v1/users/me` (auth) |
| Body (PATCH) | `{ name?, bio?, interests?: string[] }` |
| Returns | Public profile: name, username, bio, avatar, interests, followersCount, followingCount, recipesCount, `isFollowing` (signed-in non-owner viewers only) |

**Acceptance criteria:**
- [x] Public profile never exposes email unless it's the owner
- [ ] Username change validated for uniqueness (optional feature — can lock username)

### A6 · Avatar upload

| | |
|---|---|
| Endpoint | `POST /api/v1/users/me/avatar` |
| Body | `multipart/form-data` with `file` (≤ 5 MB, jpeg/png/webp) |
| Returns | `{ avatarUrl }` — **Cloudinary stubbed in Phase 2:** file stored on disk at `/uploads/avatars/…`, served statically by the API |

**Acceptance criteria:**
- [x] Old avatar replaced (previous file removed from disk; Cloudinary public_id reuse when real Cloudinary lands)
- [x] Invalid file type/size → `400` with clear message

### A7 · Follow / Unfollow

| | |
|---|---|
| Endpoint | `POST /api/v1/users/:id/follow` · `DELETE /api/v1/users/:id/follow` |
| Returns | `200` → `{ following: true/false, followersCount }` |

**Acceptance criteria:**
- [x] Cannot follow yourself → `400`
- [x] Double-follow is idempotent (no duplicate rows; second call returns existing state)
- [x] Unfollow decrements count
- [x] Composite PK `(followerId, followingId)` guarantees uniqueness

---

## Group B — Recipe Management *(Phase 3)*

### B1 · Create recipe

| | |
|---|---|
| Endpoint | `POST /api/v1/recipes` |
| Body | `{ title, description, prepTimeMin, cookTimeMin, servings, cuisine, category, visibility, coverImage?, ingredients: [{ ingredientId?, name?, quantity, unit, isOptional }], instructions: [{ text, image? }] }` |
| Returns | `201` → Recipe (detail shape) |
| Validation | title 3–120; prep/cook 0–1440; servings 1–50; ≥ 1 ingredient; ≥ 1 instruction; ingredient quantity > 0 |

**Acceptance criteria:**
- [x] Recipe created in a **transaction** (recipe + ingredients + instructions together)
- [x] Unknown free-text ingredient creates/links catalog entry with normalized name (or stores free-text — decided in SCHEMA)
- [x] `slug` auto-generated from title + uniqueness suffix
- [x] Only authenticated users can create

### B2 · Edit recipe

| | |
|---|---|
| Endpoint | `PATCH /api/v1/recipes/:id` |
| Auth | Owner only (403 otherwise) |
| Returns | Updated recipe |

**Acceptance criteria:**
- [x] Non-owner receives `403`
- [x] Ingredients/instructions replaced atomically when provided (delete+recreate within transaction, or diff update)
- [x] `updatedAt` bumped

### B3 · Delete recipe

| | |
|---|---|
| Endpoint | `DELETE /api/v1/recipes/:id` |
| Returns | `204` |

**Acceptance criteria:**
- [x] Soft delete (`deletedAt` set) — excluded from all lists/search/detail
- [x] Owner only; comments/likes remain in DB (orphaned, acceptable in v1)

### B4 · List recipes

| | |
|---|---|
| Endpoint | `GET /api/v1/recipes?page=1&limit=20&sort=newest|popular|rating` |
| Returns | `{ items: RecipeSummary[], meta: { page, limit, total, totalPages } }` |

**Acceptance criteria:**
- [x] Only `PUBLIC`, non-deleted recipes
- [x] Default sort `newest`; `popular` = like count; `rating` = weighted average
- [x] Invalid page → clamped or `400`

### B5 · Recipe detail

| | |
|---|---|
| Endpoint | `GET /api/v1/recipes/:slug` (public) or `/:id` |
| Returns | Full recipe: author, ingredients (with names), instructions, rating summary, counts (likes, comments, favorites), `viewerHasLiked` etc. when authenticated |

**Acceptance criteria:**
- [x] Private recipe → `404` for non-owner (not 403, to avoid existence leak — document choice)
- [ ] Includes `match` block when requested via search context (P4)

### B6 · Visibility (public/private)

- Toggle via `PATCH /api/v1/recipes/:id { visibility }`.
- **Acceptance:** private recipes excluded from lists, search, feeds, and other users' detail views; owner sees a "Private" badge.

### B7 · My recipes

| | |
|---|---|
| Endpoint | `GET /api/v1/users/me/recipes?includePrivate=true` |
| **Acceptance:** owner sees own public + private; pagination works; delete/edit affordances present. |

### B8 · Servings & ingredient scaling

- Recipe cards and the detail page show the recipe's servings; the detail page has a `− N +` serving adjuster clamped to **1–12** (prefilled with the recipe's servings) that scales every ingredient quantity client-side. Once changed, a **"Reset to original (N)"** action restores the base servings.
- Ingredient rows render as `Name – amount` (e.g. `Paneer – 200 g`, `Onion – ½ cup`) through one shared, unit-tested `formatQuantity(quantity, unit)` / `formatIngredientLine` helper (mixed numbers, fractions like ½/¼/¾, pluralised units; "to taste" when quantity is null). Recipe detail, planner cards and grocery lines all use the same formatter.
- **Add to planner** on the recipe detail page opens a modal with 7 day pills (today preselected), 3 slot pills (defaults to the slot matching the recipe category: Breakfast → BREAKFAST, Lunch → LUNCH, Dinner → DINNER) and a **1–12 servings stepper prefilled with the currently selected detail-page servings**. Submitting fetches/creates the week plan, upserts the entry (`PUT /meal-plans/:id/entries` with the chosen servings) and invalidates planner + history queries.

---

## Group C — Smart Ingredient Search ★ *(Phase 4)*

### C1 · "What's in My Kitchen?" search

| | |
|---|---|
| Endpoint | `POST /api/v1/search/ingredients` |
| Body | `{ ingredients: string[] (catalog ids or names), filters?: { maxTotalTime?, veg?, cuisine?, category? }, page?, limit? }` |
| Alternative | `GET /api/v1/search?q=...` for text-only search |
| Returns | `{ items: [ { recipe: RecipeSummary, match: { matched, total, percent, missing: string[], matchedNames: string[] } } ], meta }` |

**Matching algorithm (v1):**

```
For each recipe:
  required = recipe.ingredients where isStaple = false
  matched  = required ∩ userIngredients   (via ingredientId, after alias normalization)
  percent  = round( matched.count / required.count × 100 )
Sort by: percent DESC, weightedRating DESC, createdAt DESC
Filter:  percent > 0   (unless user explicitly allows zero-match, off by default)
```

- **Staples** (salt, water, oil, sugar, common spice blends) flagged in catalog so they never distort scoring.
- Alias resolution: typed "aloo" → `ingredient:potato`.

**Acceptance criteria:**
- [x] 4/4 ingredients → 100%, 3/4 → 75%, missing list correct
- [x] Recipes needing only staples excluded from denominator
- [x] Alias input ("aloo", "potatoes") resolves to same catalog id as "potato"
- [x] Zero-match recipes omitted by default
- [x] p95 response < 500 ms on seed dataset

### C2 · Match display

Each result card shows: `4/5 ingredients · 80%`, missing chips (`needs: paneer, cream`), time, veg badge, rating.  
**Acceptance:** missing list always matches server computation (client never recomputes).

### C3 · Filters

`maxTotalTime` (prep+cook), `veg` (true/false), `cuisine`, `category` — combinable with ingredient search and text search.  
**Acceptance:** filters compose with AND logic; removing a filter widens results.

### C4 · Text search

| | |
|---|---|
| Endpoint | `GET /api/v1/search?q=pulao` |
| Implementation | PostgreSQL full-text (`tsvector` on title+description) + `pg_trgm` similarity fallback |

**Acceptance:** typo "pulav" still finds "Veg Pulao" via trigram; results ranked by ts_rank.

### C5 · Ingredient catalog

| | |
|---|---|
| Endpoint | `GET /api/v1/ingredients?q=...` (typeahead) |
| Returns | `[{ id, name, isVeg, category }]` capped at 20 |

**Acceptance:** typeahead returns < 100 ms; supports substring + alias matches; seed ships ≥ 150 ingredients with aliases.

### C6 · AI Kitchen Assistant ★ *(Phase 7 AI push)*

| | |
|---|---|
| Endpoint | `POST /api/v1/ai/kitchen` `{ text, maxTimeMin?, veg? }` — public, `@Throttle 10/min` |
| Returns | `201` → `{ aiAssisted, parsed, matchMode: 'complete' \| 'closest', results: [{ recipe, match, totalTimeMin, score }], tip? }` |
| Page | `/ai` — natural-language textarea + example chips + time/veg filters + results grid |

- **AI path** (`AI_ENABLED` + `AI_API_KEY` set): Gemini (`@nestjs/ai` + `@ai-sdk/google`, default `gemini-2.5-flash`) parses the free-text line into `{ ingredients[], maxTimeMin, veg, note }` and writes a ≤ 45-word chef tip.
- **Fallback path** (key missing / model error / quota): deterministic keyword parser (quantity/unit/parenthetical extraction, cap 15 items) sets `aiAssisted: false` → UI shows a "smart-match mode" banner; never a 500.
- **Matching:** every recognised entered ingredient must appear in the recipe; generic `rice` matches either Rice or Basmati Rice. Salt, sugar, oil, water and basic shelf-stable spices are assumed only in this assistant; fresh herbs and aromatics (green chilli, curry leaves, mint, saffron) remain required. All public candidates are ranked (no pre-ranking cap), and zero-match or spices/staple-only recipes are excluded.
- **Ranking:** complete matches (0 missing) are returned first, sorted by blended score — `score = 0.6 × match + 0.25 × time + 0.15 × rating` (time ceiling 60 min; unrated = neutral 0.5; top 8). When no complete match exists, closest matches that use every entered ingredient are returned with `matchMode: 'closest'`, sorted by fewest missing ingredients then score, top 8.
- **Caching:** identical requests served from an in-memory cache (10 min TTL, 200 entries).
- **Add to planner:** every result card → day/slot modal → `PUT /meal-plans/:id/entries` (E2); guests are sent to `/login`.

**Acceptance criteria:**
- [x] "2 potatoes, 1 onion, some rice" returns ranked recipes with match % + missing list + score
- [x] Entered ingredients are all required: "rice and chicken" excludes rice-only, chicken-only and egg recipes; basic spices do not count as missing
- [x] Complete matches are returned with `matchMode: 'complete'`; otherwise closest matches using every entered ingredient are returned with `matchMode: 'closest'` and a UI banner
- [x] `maxTimeMin` / `veg` filters narrow results; gibberish input → `results: []` (no error)
- [x] Endpoint works with AI disabled (fallback parser) — page shows "smart-match mode" banner + tip omitted
- [x] Each result: "Add to planner" → entry appears in `/planner` for the chosen day/slot
- [x] Unknown body key → 422 (validation whitelist); empty/missing `text` → 422
- [x] Entry points: home hero "Cook with what you have" link, Search page banner, NavBar "AI Kitchen"

---

## Group D — Social Community *(Phase 5)*

### D1 · Like / Unlike

| | |
|---|---|
| Endpoint | `POST /api/v1/recipes/:id/like` · `DELETE .../like` |
| Returns | `200` → `{ liked, likeCount }` |

**Acceptance criteria:**
- [x] One like per user (composite PK); double-like is idempotent
- [x] `likeCount` transactional and accurate on detail
- [x] Toggle state echoed to signed-in viewer in detail response (`viewerHasLiked`)

### D2 · Comments (1-level replies)

| | |
|---|---|
| Endpoints | `POST /api/v1/recipes/:id/comments` `{ body, parentId? }` · `GET .../comments?page` · `PATCH /api/v1/comments/:id` · `DELETE /api/v1/comments/:id` |
| Returns | `201` comment · page of comments newest-first with `replyCount`/`replies` · `204` on delete |

**Acceptance criteria:**
- [x] Body 1–1000 chars (validated)
- [x] `parentId` must be a top-level comment on the same recipe (reply-to-reply → `400`)
- [x] Owner-only edit/delete (`403` otherwise)
- [x] Soft-delete tombstone: still listed, body replaced with "[deleted]", `commentCount` drops
- [x] Listing returns newest-first with reply counts

### D3 · Ratings (1–5 + review)

| | |
|---|---|
| Endpoint | `POST /api/v1/recipes/:id/ratings` `{ stars: 1-5, review? }` (upsert) |
| Display formula | `weighted = (v/(v+m))×R + (m/(v+m))×C` where `m`=min votes (5), `C`=global mean (3.5), `v`=count, `R`=avg — `apps/api/src/common/weighted-score.ts` |

**Acceptance:**
- [x] One row per (user, recipe); re-rating updates, not duplicates
- [x] Detail shows both raw avg (`4.6 (120)`) and count; lists sort by weighted value
- [x] User's own rating echoed to client (`viewerRating`)

### D4 · Favorites

| | |
|---|---|
| Endpoint | `POST/DELETE /api/v1/recipes/:id/favorite` · `GET /api/v1/users/me/favorites` |
| Returns | `200` → `{ favorited, favoriteCount }` |

**Acceptance criteria:**
- [x] Idempotent toggle; `viewerHasFavorite` on detail
- [x] Favorites list paginated
- [x] Removed recipe disappears from list

### D5 · Following feed

| | |
|---|---|
| Endpoint | `GET /api/v1/feed/following?page=` |

**Acceptance criteria:**
- [x] Returns public recipes from followed users, newest first
- [x] Empty state when following nobody (frontend: "Follow cooks to build your feed")
- [x] Each recipe appears once (dedupe)

### D6 · "I Tried This Recipe" ★

| | |
|---|---|
| Endpoint | `POST /api/v1/recipes/:id/attempts` `multipart: file, note?` · `GET .../attempts` · `DELETE /api/v1/attempts/:id` |
| Returns | `201` attempt (author + date + note + `imageUrl`) |

**Acceptance criteria:**
- [x] Photo ≤ 5 MB, jpeg/png/webp — stored on disk at `/uploads/attempts/…` (Cloudinary stubbed, same as avatars/covers)
- [x] Attempt shows author + date + note; appears in recipe detail gallery section
- [x] Attempt author can delete own attempt (file unlinked from disk)

### D7 · Share link

**Acceptance criteria:**
- [x] Public recipes get canonical URL `/recipes/:slug` — renders full detail for guests, no login
- [x] Private recipe → 404 page for non-owners

### D8 · Report content

| | |
|---|---|
| Endpoint | `POST /api/v1/reports` `{ targetType: RECIPE\|COMMENT\|DISH_REVIEW, targetId, reason }` |
| Returns | `201` → `{ reported: true }` · duplicate → `409` |

**Acceptance criteria:**
- [x] One report per user per target (unique constraint prevents spam)
- [x] Status starts `PENDING`
- [x] No public disclosure of reporter (response never echoes who reported)
- [x] Admin moderation UI (P8) — reports queue with search/status context and triage (`REVIEWED`/`RESOLVED`/`DISMISSED`), plus dish review hide/restore and flagged dishes (M11)

### D9 · Testimonials feed (home)

| | |
|---|---|
| Endpoint | `GET /api/v1/testimonials` (public) |
| Returns | up to 6 `{ user, recipe, stars, review, createdAt }` — derived from ratings, newest first |

**Acceptance criteria:**
- [x] Only substantial reviews become testimonials: stars ≥ 4, review ≥ 20 chars, recipe PUBLIC and not soft-deleted
- [x] Newest first; bounded scan (take 30, slice 6) — no dedicated table, reads the `ratings` source
- [x] Home renders "Why RecipeHub" stats + testimonials row (`TestimonialCard`); real reviews first (max 3), padded with editorial quotes so the row always has 3

---

## Group E — Weekly Meal Planner *(Phase 6)* ✅

### E1 · Get/create week plan

| | |
|---|---|
| Endpoint | `GET /api/v1/meal-plans?weekStart=2026-12-14` · `POST /api/v1/meal-plans` `{ weekStart }` |
| Returns | `{ id, weekStart, entries: [{ id, date, slot, recipeId, servings, completed, recipe }] }` |

**Acceptance:**
- [x] `weekStart` normalized to Monday (any day of that week maps to it)
- [x] Auto-create on first access; explicit POST has the same get-or-create semantics
- [x] Plan scoped to owner (per-user unique on `userId + weekStart`)

### E2 · Add / replace meal entry

| | |
|---|---|
| Endpoint | `PUT /api/v1/meal-plans/:id/entries` `{ date, slot: BREAKFAST\|LUNCH\|DINNER, recipeId, servings }` |
| Returns | `200` → `{ entry }` |

**Acceptance:**
- [x] `PUT` upserts — existing (date, slot) cell replaced in place, never duplicated
- [x] Date must fall within the plan week (`400` otherwise)
- [x] Recipe must be visible to user — public or own (`404` for unknown/other's private)
- [x] Servings 1–20 (`422` outside range); unknown slot → `422`

### E3 · Remove / complete

| | |
|---|---|
| Endpoint | `DELETE /api/v1/meal-plans/:id/entries?date=&slot=` · `PATCH .../entries/complete` `{ date, slot, completed: true }` |
| Returns | `204` (idempotent) · `200` → `{ entry }` |

**Acceptance:**
- [x] Completed entries visually checked in grid (forest check + reduced opacity)
- [x] State persists across sessions (stored on the entry row)
- [x] Missing cell → `404` on complete; delete of missing cell still `204`

### E4 · History

`GET /api/v1/meal-plans` returns past weeks (latest 12) as `{ id, weekStart, entryCount, completedCount }`.
**Acceptance:**
- [x] Clicking a past week in the "Recent plans" selector opens that week's grid for re-plan

**Planner UI shape (grid):**

| Day | Breakfast | Lunch | Dinner |
|---|---|---|---|
| Mon 14 | [recipe] ×2 | — | [recipe] ×4 |

**Acceptance (UI):**
- [x] 7×3 grid (desktop: 110px meal-label column + 7 day columns, 96px rows) / stacked day cards (mobile) — DESIGN §5.5
- [x] Filled cell: 96px mini card — thumbnail, title (truncated + hover tooltip), "N serving(s)", completed → forest check badge; hover-only ⋯ menu (replace/remove/complete) + always-visible ✕
- [x] Servings are chosen when adding a recipe: the planner picker and the recipe-detail **Add to planner** modal both offer a 1–12 stepper prefilled with the recipe's servings (the cell itself displays "N serving(s)")
- [x] Empty cell → dashed "+ Add Recipe" opens the recipe picker modal (Search | Favorites tabs), pre-filtered to the slot's category (Breakfast / Lunch / Dinner) with a **"Show all recipes"** toggle to browse every category
- [x] Seeded demo accounts have a full 7-day × 3-slot plan (21 distinct dishes, correct category per slot, varied veg/non-veg); meal-plan entries include their recipe's `category { name, slug }` so the picker can follow the slot
- [x] Empty week → "Plan your first meal" CTA
- [x] Weekly nutrition summary bar below planner: `~{kcal} kcal`, `~{protein}g`, "Healthy & Balanced" (`sumNutrition` over the week's planned entries)

---

## Group F — Automatic Grocery List *(Phase 6)* ✅

### F1 · Generate from meal plan

| | |
|---|---|
| Endpoint | `POST /api/v1/grocery-lists/from-plan` `{ mealPlanId }` |
| Returns | `201` → `{ id, weekStart, mealPlanId, items: [...] }` |

**Acceptance:**
- [x] Runs in a transaction; scales each ingredient quantity by `entry.servings / recipe.servings`
- [x] Aggregates by `ingredientId`; one `GroceryList` per (user, week)
- [x] Regeneration replaces old GENERATED rows (positions re-sequenced from 0); owner-only (`403`)

### F2 · Aggregation & unit merging

```
same ingredient + same unit family  → sum quantities
g  ↔ kg   (1000)      ml ↔ L (1000)      tsp ↔ tbsp (×3) — fixed conversion map
incompatible units for same ingredient → keep as separate lines (no silent guessing)
```

**Acceptance:**
- [x] 500 g + 500 g → 1 kg (friendly display: base unit until ≥1000, then kg/l; us units step tsp→tbsp→cup)
- [x] Mixed "2 cups + 300 ml" remains two lines
- [x] Different ingredients never merge; quantities rounded to 2 dp

### F3 · Check-off & manual items

| | |
|---|---|
| Endpoints | `PATCH /api/v1/grocery-items/:id { checked }` · `POST /api/v1/grocery-lists/:id/items` `{ name, quantity, unit }` · `DELETE /api/v1/grocery-items/:id` · `GET /api/v1/grocery-lists?weekStart=` |
| Returns | `200 { id, checked }` · `201 { item }` · `204` · list or `404` (not generated yet) |

**Acceptance:**
- [x] Checks persist across requests; header shows `done / total` pill + progress bar with % label
- [x] Items grouped into collapsible categories (Veggies, Proteins, Staples, Dairy, Spices, Snacks, Baking, Pantry — icon + name + count) from the ingredient catalog, fallback Pantry
- [x] Manual items (`source: MANUAL`) survive regeneration; GENERATED rows do not
- [x] `GET ?weekStart=` returns `404` until generated (no auto-create)
- [x] Each item's originating recipes shown in a hover tooltip "Needed for: …" (FR-6.3, computed from the plan)
- [x] Footer: `+ Add Item` (inline add row), Clear list (confirm modal → removes all items), Download menu (.txt / .csv / print)
- [x] Owner-only mutations (`403` for others)

---

## Group G — Platform Features *(P1 + P7)*

| ID | Feature | Notes | Phase |
|---|---|---|---|
| G1 | Pagination | Cursor or offset; `meta { page, limit, total, totalPages }` on every list | P3 |
| G2 | Error envelope | `{ statusCode, message, error }` from global exception filter | P1 |
| G3 | Seed script | **103 recipes** — 38 catalog + 75 curated Indian (25 breakfast / 25 lunch / 25 dinner, local covers + `docs/IMAGE_CREDITS.md`), 211 ingredients + 234 aliases, 3 demo cooks (`Demo1234!`), 155 ratings, 150 likes, 38 comments, 15 cooked attempts, 4 current-week 21-dish meal plans + generated grocery lists — **critical for demos**; idempotent (recipe upsert, demo-user upsert, demo reviews pinned `2026-01-01`, week-scoped plan/grocery ids), root `pnpm seed` | P1 skeleton, P7 full |
| G4 | Swagger | `/api/docs` open in dev; used for viva walkthrough | P1 |
| G5 | Rate limiting | `@nestjs/throttler` — global 100/min, auth 10/min (refresh 30/min — cookie-gated, hit by every tab/page load) | P7 |
| G6 | Health check | `GET /api/v1/health` → `{ status, db: ok }` | P1 |
| G7 | CORS + security headers | Helmet, origin = web app URL | P1 |

---

## Group H — Advanced / Optional *(Phase 8, only if time)*

| ID | Feature | Description | Depends on |
|---|---|---|---|
| H1 | AI recipe generator | Input ingredients → LLM (Gemini/OpenAI) returns structured recipe; user can save it as a real recipe | P3 recipe model |
| H2 | Ingredient image recognition | Upload fridge/ingredient photo → CV model (Google Vision / Gemini vision) → ingredient list → feed into C1 search | C1 |
| H3 | Nutrition calculator | **Partial ✅**: per-serving `kcal`/`protein` on Recipe + planner nutrition summary bar. Still open: carbs/fats, ingredient-level nutrition data (USDA or static table) | P3 |
| H4 | Smart cooking mode | Step-by-step fullscreen view with timers and progress bar — pure frontend | P3 |
| H5 | Multilingual (Hindi) | i18n UI strings + recipe `language` field; optional translated UI | P7 polish |
| H6 | Google login | OAuth 2.0 PKCE via `@nestjs/passport` + google strategy | P2 |
| H7 | Real-time notifications | Socket.IO for new comments/follows | P5 |
| H8 | Admin moderation UI | Reports queue with triage actions + dish review hide/restore and flagged dish hints — **shipped (M11)** | D8 |

**Priority order if time runs short:** H4 → H1 → H3 → H5 → H6 → H2 → H7 → H8.

---

## Group M — Cloud Kitchen Marketplace *(Phase 9 — leader feedback)* ✅

*Leader feedback:* "the site feels static compared to Zomato." Group M makes RecipeHub transactional: browse seeded cloud kitchens, order real dishes, and track status live. **COD only; flat ₹25 delivery fee; server-side pricing; snapshotted order items.** Seed kitchens (`demo_chef` → Spice Route Kitchen, `demo_baker` → Mira's Bake House) can be managed in-app, and any signed-in user can open their own kitchen (M10).

*Marketplace upgrade:* structured Indian delivery addresses (name, 10-digit mobile, 6-digit PIN, flat/street, landmark, city, state) with a **saved address book** (`/addresses`, max 10, default address); each order snapshots the address; menus grouped by **dish category**; **full dish CRUD + image upload** for owners and admins; **self-service kitchen onboarding** (`/kitchen` → `OpenKitchenModal`, new kitchens pending admin approval); a global **admin panel** (`/admin`, `demo_admin` / `Demo1234!`) with stats, kitchen approve/reject, user role/ban controls, and a dish-review moderation/report queue; and an order **status timeline** with timestamps plus customer ↔ owner ↔ admin advancement.

*Reviews & moderation (M11):* customers can review only dishes on their own `DELIVERED` order (1–5 stars, optional ≤500-char review, one per order+dish); public kitchen detail shows visible ratings and recent reviews; kitchen owners can publicly reply to visible reviews on their own dishes; admins can hide/restore reviews with audit fields and triage `DISH_REVIEW` reports; dishes are automatically flagged for review when recent verified ratings fall below 2.5 (≥5 ratings in 30 days) or pending reports target visible reviews (≥3 in 30 days).

### M1 · Browse kitchens (`/kitchens`)

| | |
|---|---|
| Endpoint | `GET /api/v1/kitchens` — public → `[{ id, slug, name, area, tagline, imageUrl, isOpen, owner{username,name}, dishCount, minPriceCents }]` |
| Page | `/kitchens` — PageHeader ("Food from our *cloud kitchens*") + intro card "Run a home kitchen?" → **Open your kitchen** (`/kitchen`) + card grid: 4:3-ish image (`bg-sage` fallback), "Open now"/"Closed" pill top-left, name, uppercase `area · by @owner`, tagline, footer `N dishes · from ₹X` + "See menu →" |

- Home page also shows a "Cloud kitchens" section (tint bg) with up to 3 kitchens + "Browse all kitchens".
- The intro card links to `/kitchen`; guests are sent through `/login` and returned to the dashboard after signing in.
- **Acceptance criteria:**
  - [x] Both seeded kitchens render with dish count and starting price (`from ₹99` / `from ₹79`)
  - [x] Loading skeletons, empty state ("No kitchens open yet"), error state with Retry
  - [x] Unknown slug → 404 handled on the detail page, not a crash

### M2 · Kitchen menu (`/kitchens/:slug`)

| | |
|---|---|
| Endpoint | `GET /api/v1/kitchens/:slug` — public → `{ kitchen, dishes }` (available dishes only, sorted by category then name; `404` unknown slug) |
| Page | `/kitchens/:slug` — back link "All kitchens", banner (image, name, open pill, `area · by name (@username)`, tagline, dish count + starting price), **category-grouped menu sections** (each heading shows item count), dish rows (80px thumbnail/fallback, veg/non-veg marker, name, 2-line description, `₹price · N min`, Add button ↔ `− qty +` stepper) |

- Closed kitchen: banner pill "Closed", notice banner, Add buttons + checkout disabled.
- Stepper caps at 20 per dish; cart/checkout state resets when the slug changes (remount via `key={slug}`).
- Empty menu (all dishes sold out) shows a friendly message instead of a blank list.
- **Acceptance criteria:**
  - [x] Seeded kitchens render their menus grouped by category (Spice Route: Main Course / Rice & Biryani / Breakfast; Mira's: Desserts / Breads & Pizzas / Beverages / Breakfast / Main Course)
  - [x] Veg/non-veg markers use `veg` / `terracotta` dots (no emoji)
  - [x] Unavailable dishes are excluded from the public menu; 404 → "Kitchen not found" EmptyState with Browse kitchens action

### M3 · Cart & cash-on-delivery checkout

| | |
|---|---|
| Endpoint | `POST /api/v1/orders` (auth) `{ kitchenId, items[{ dishId, quantity 1..20 }], fullName, phone, pincode, line1, line2, landmark?, city, state, note? ≤300, saveAddress? }` → `201` OrderView |
| Rules | Server prices from live dishes; duplicate dish lines merged; ≤ 20 distinct lines; flat `deliveryFeeCents = 2500`; item `name`/`priceCents` snapshotted; **structured address validated** (phone `/^[6-9][0-9]{9}$/`, PIN `/^[1-9][0-9]{5}$/`) and snapshotted on the order (`address` text kept in sync); `saveAddress` best-effort saves to the address book; `400` if kitchen closed or dish belongs to another kitchen; `422` on validation |
| Cart panel | Sticky aside with line items + Subtotal / Delivery / Total and accent "Proceed to checkout · Cash on delivery"; opens **CheckoutModal**: saved-address radio cards (default preselected) or "Use a new address" structured form, "Save this address" checkbox, optional kitchen note, COD total, guest hint |

- Guest click → `/login`. Checkout validates client-side before submitting. Success → invalidate `['my-orders']` + `['addresses']`, toast, redirect `/orders/:id`. Errors surface inline/toast (`getErrorMessage`).
- **Acceptance criteria:**
  - [x] Paneer Butter Masala × 1 + Aloo Paratha × 2 → subtotal ₹347 + ₹25 delivery = **₹372** (same as seeded `seed_order_1`)
  - [x] Duplicate dish ids merge; qty > 20 / < 1 / empty items / missing or invalid name, phone, PIN, lines, city, state / unknown key → `422`
  - [x] `saveAddress: true` creates a saved address for the caller; `deliveryAddress` + single-item `history: [PLACED]` returned
  - [x] Closed kitchen → `400`; other kitchen's dish → `400`; unknown dish → `404`; guest → `401`

### M4 · My orders (`/orders`)

| | |
|---|---|
| Endpoint | `GET /api/v1/orders` (auth) — caller's orders newest first, limit 50 |
| Page | `/orders` — stacked order cards: kitchen name, `area · placed time`, StatusPill, one-line item summary, total, "Track order →" |

- Polls every 15 s; entry points: account menu "My orders" (desktop + mobile drawer) and the back link from order tracking.
- **Acceptance criteria:**
  - [x] Seeded `rajgupta` sees the sample PREPARING order from Spice Route Kitchen at ₹372
  - [x] Fresh user sees "No orders yet" → Browse kitchens; other users' orders never appear
  - [x] Loading skeletons / error + Retry

### M5 · Order tracking & cancellation (`/orders/:id`) ★

| | |
|---|---|
| Endpoints | `GET /api/v1/orders/:id` (auth: customer, kitchen owner or `ADMIN`, else `403`); `PATCH /api/v1/orders/:id/status` `{ status }` (auth + role; `ADMIN` may advance any order) → OrderView with refreshed `nextStatuses` and `history` |
| State machine | `order-state.ts`: `PLACED → ACCEPTED → PREPARING → READY → OUT_FOR_DELIVERY → DELIVERED`; `CANCELLED` from `PLACED`/`ACCEPTED` (owner or admin) and `PLACED` only (customer); `DELIVERED`/`CANCELLED` terminal |
| Concurrency | Transition applied via `updateMany({ where: { id, status: from } })` inside a transaction that also appends an `OrderStatusEvent` — a stale client gets `400` "status is now …" and never overwrites |
| Page | `/orders/:id` — back link (admin → `/admin`, owner → `/kitchen`, customer → `/orders`), status card (StatusPill, 6-node stepper with filled forest nodes/connectors + current ring + per-step timestamps, "Live · refreshes every 10s" hint, cancelled banner with timestamp instead of stepper), role-aware action buttons from `nextStatuses` ("Cancel order" / "Reject order" outline), items + Subtotal / Delivery / "Total (cash on delivery)", aside Delivery details (kitchen link, **structured delivery address** + phone, note, ordered by, **status timeline** with timestamps) |

- Polling stops at `DELIVERED`/`CANCELLED` (`refetchInterval` function); mutations also invalidate `['my-orders']`, `['kitchen-orders']`, `['admin-orders']`.
- **Acceptance criteria:**
  - [x] Full walk owner: ACCEPTED → PREPARING → READY → OUT_FOR_DELIVERY → DELIVERED; further transitions → `400`
  - [x] Customer cancels own `PLACED` order; customer cannot advance; owner cannot cancel once `PREPARING`; unrelated user → `403`; unknown id → `404`; invalid status string → `422`
  - [x] Admin can view and advance any order; transitions append history entries (`history` length grows per step)
  - [x] Order detail reflects owner changes on the next 10 s poll
  - [x] Seeded `seed_order_1` is PREPARING with 3 history events (placed/accepted/preparing) → customer sees no actions, owner/admin sees "Mark ready"

### M6 · Owner kitchen dashboard (`/kitchen`)

| | |
|---|---|
| Endpoints | `GET /api/v1/kitchens/mine` (auth — caller's kitchens incl. all dishes); `GET /api/v1/kitchen/orders` (auth — orders for caller's kitchens, newest 100, `[]` if none); `PATCH /api/v1/kitchens/:id` (open/close + profile); dish management endpoints in M8 |
| Page | `/kitchen` — PageHeader ("Your kitchen, *live*"); "My kitchens" header + **Open another kitchen** button, cards (name, area, dish count, status pill (Open/Closed or Pending review/Rejected), **Close/Open kitchen** only when approved, **Edit profile** / **Update & resubmit**, **Manage menu** expander → `DishManager`, View menu → for approved only); pending/rejected helper banners with review note; "Incoming orders" cards (customer name + @username, kitchen · placed time, StatusPill, items, **structured delivery block** with name/phone/landmark/city/PIN + Note, total · COD, next-status buttons, Open order →); header note "Refreshes every 10 seconds" |

- Entry points: account menu "Kitchen dashboard" (desktop + mobile drawer), `/kitchens` intro card, and `POST /api/v1/kitchens` via `OpenKitchenModal` in M10.
- Non-owners get the "Open your cloud kitchen" EmptyState with an **Open a kitchen** action; the demo accounts (`demo_chef` / `demo_baker`, password `Demo1234!`) remain available as pre-populated owners.
- **Acceptance criteria:**
  - [x] `demo_chef` sees Spice Route Kitchen and incoming orders; a fresh owner sees their kitchen + "No orders yet"
  - [x] Owner can close/open an approved kitchen (closed kitchen rejects new orders with `400`; non-approved kitchens cannot be opened), edit their profile (rejected kitchens resubmit to `PENDING`), and manage the menu inline via `DishManager`; pending/rejected kitchens stay hidden from buyers
  - [x] Status buttons call `PATCH /orders/:id/status` for the order's valid owner transitions only; success toasts, invalidates `['kitchen-orders']`, updates `['order', id]` cache
  - [x] Plain customer gets the "Open your cloud kitchen" state and can create one without leaving `/kitchen` — no other orders leaked; error state with Retry

### M7 · Saved addresses & structured checkout (`/addresses`)

| | |
|---|---|
| Endpoints | `GET/POST /api/v1/addresses`, `PATCH/DELETE /api/v1/addresses/:id` (auth, ownership enforced, max 10 via `MAX_SAVED_ADDRESSES`); first address auto-default; setting default unsets others; deleting the default promotes the newest |
| Validation | `fullName` 2–80, `phone` `/^[6-9][0-9]{9}$/`, `pincode` `/^[1-9][0-9]{5}$/`, `line1` 3–150, `line2` 3–200, `landmark?` ≤100, `city` 2–80, `state` 2–80, `label` 1–30 (default "Home") |
| Page | `/addresses` — address cards with label, Default pill, full address + phone, Edit/Delete actions, "Set as default"; add/edit modal (`AddressFormModal`) reusing `AddressFields`; empty state → "Add your first address" |
| Checkout | `CheckoutModal` lists saved addresses as radio cards (default preselected), "Use a new address" toggle + same `AddressFields`, "Save this address" checkbox, link to manage addresses; new address validates on client and server |

- Entry points: account menu "Saved addresses" (desktop + mobile drawer) and "Manage addresses" link inside checkout.
- **Acceptance criteria:**
  - [x] CRUD works per user (another user's address is invisible/forbidden); list is default-first
  - [x] Max 10 addresses → `400`; invalid phone/PIN/fields → `422`
  - [x] Deleting the default promotes the newest remaining address; orders keep a frozen address snapshot

### M8 · Menu management (owner + admin)

| | |
|---|---|
| Endpoints | `POST /api/v1/kitchens/:kitchenId/dishes`; `PATCH/DELETE /api/v1/kitchens/:kitchenId/dishes/:dishId` (`204` delete, cleans local image); `POST /api/v1/kitchens/:kitchenId/dishes/image` (multipart `file` — jpeg/png/webp ≤5 MB → `{ imageUrl: '/uploads/dishes/dish-<uuid>.<ext>' }`) |
| Permissions | `KitchensService.assertCanManage`: kitchen owner (`ownerId === user.id`) or `ADMIN`; others `403`, unknown kitchen/dish `404` |
| Rules | `name` 2–80, `category` 2–40 (default "Main Course"), `description?` ≤300, `priceCents` int 100–10,000,000 (₹1–₹1,00,000), `prepTimeMin` int 1–240, `isVeg`, `available`, `imageUrl` http(s) or `/uploads/...` |
| UI | `DishManager` in `/kitchen` and `/admin`: shows all dishes (incl. sold out), quick "Mark sold out"/"Make available" toggle, Add/Edit via `DishFormModal` (₹ ↔ paise conversion, category datalist, veg/available flags, photo URL or upload preview), delete with confirm |

- Deleting a dish keeps past order items (`dishId` becomes `NULL`, name/price snapshotted).
- **Acceptance criteria:**
  - [x] Owner edits only own kitchen; other owner or customer → `403`; admin edits any kitchen
  - [x] Image upload rejects wrong MIME type (`400`), missing file (`400`), non-owner (`403`), unauthenticated (`401`); delete removes uploaded file
  - [x] Validation (price too low, bad name/category/prep time) → `422`

### M9 · Admin panel & order operations (`/admin`)

| | |
|---|---|
| Endpoints | `GET /api/v1/admin/kitchens` (all kitchens + full menus + ownerId + moderation status); `PATCH /api/v1/admin/kitchens/:id/review` (`{ status: 'APPROVED' | 'REJECTED', note? }`); `GET /api/v1/admin/users`; `PATCH /api/v1/admin/users/:id/role`; `PATCH /api/v1/admin/users/:id/ban`; `GET /api/v1/admin/stats`; `GET /api/v1/admin/orders` (all orders newest first) — `AdminGuard`: auth required (`401`), role `ADMIN` required (`403`) |
| Page | `/admin` — non-admin gets "Admins only" EmptyState; summary cards (users, banned users, kitchens, pending review, open now, dishes, orders, active orders, delivered revenue); **Kitchens** section with moderation status pill, review note, Approve/Reject actions, open/close toggle (approved only) + `Manage menu` expander; **Users** section with search, role/counts summary, role toggle (Make admin/Remove admin) and Ban user/Unban (self and last-admin guardrails); **All orders** section with status filter pills + counts, structured order cards, next-status buttons, Open order → (10 s polling) |
| Account | Seeded `demo_admin` (`seed_user_admin`, role `ADMIN`, password `Demo1234!`, not in social/plan graphs); NavBar account menu shows "Admin panel" only for admins |

- **Acceptance criteria:**
  - [x] Non-admin → `403` on admin endpoints and "Admins only" page state; guest → `401`
  - [x] Admin sees all kitchens/orders (incl. `seed_order_1`) and can advance/cancel any order
  - [x] Admin can open/close and edit dishes on kitchens owned by another user
  - [x] Kitchens opened by regular users through M10 appear automatically in `GET /admin/kitchens` with `status: PENDING` and can be approved/rejected with an optional review note; rejected kitchens close immediately
  - [x] Admin can search users, promote/demote roles and ban/unban accounts; self role/ban changes and removing the last admin are rejected (`400`); banned users cannot log in, use access tokens or refresh tokens (refresh tokens revoked), and unbanning restores login
  - [x] Admin stats reflect users, banned users, kitchens (total/pending/open), dishes, orders, active orders and delivered revenue

### M10 · Open a cloud kitchen (self-service onboarding)

| | |
|---|---|
| Endpoints | `POST /api/v1/kitchens` (auth) `{ name, area, tagline?, imageUrl? }` → `201` ManagedKitchen (starts `status: PENDING`, `isOpen: false`, slug auto-generated unique); `POST /api/v1/kitchens/image` (auth, multipart `file` — jpeg/png/webp ≤5 MB → `{ imageUrl: '/uploads/kitchens/kitchen-<uuid>.<ext>' }`); `PATCH /api/v1/admin/kitchens/:id/review` (ADMIN approve/reject) |
| Rules | Any signed-in user may open a kitchen — no role change needed; `ownerId` is the caller. Slug from the name (`cloud-kitchen` fallback), with `-2…-50` or a random suffix on collision. `name` 2–80, `area` 2–60, `tagline?` ≤200, `imageUrl` http(s) or `/uploads/...`. New kitchens start with `status = PENDING` and closed; they stay off the public marketplace and cannot be opened or ordered from until an admin approves them. Owners can build their menu while waiting; a rejected kitchen can be edited and resubmitted to `PENDING` |
| UI | `/kitchen` empty state → **OpenKitchenModal** (`features/kitchen/OpenKitchenModal.tsx`, also edits existing kitchens via optional `kitchen` prop): name, area, tagline, cover URL/upload preview; status pills + pending/rejected banners with review note; "Open another kitchen" button in "My kitchens"; `/kitchens` intro card "Run a home kitchen?" links here |
| Permissions | `PATCH /kitchens/:id`, dish CRUD and image upload work for the new owner immediately via `assertCanManage`; other users get `403`. Only admins can review kitchens; public list/detail and order placement require `APPROVED` |

- **Acceptance criteria:**
  - [x] Guest → `401`; missing/short name, area or extra fields (`isOpen`, `ownerId`) → `422`; unsafe `imageUrl` → `400`
  - [x] Created kitchen appears in `GET /kitchens/mine` and `GET /admin/kitchens` with `status: PENDING`, stays out of the public list/detail, and duplicate names get unique slugs
  - [x] Other users cannot edit the new kitchen (`403`); pending kitchens cannot be opened (`400`); owner can upload a cover; admin can reject with a note, owner edits/resubmits to `PENDING`, and admin approval makes it public and openable
  - [x] Cover upload rejects wrong MIME (`400`) and unauthenticated callers (`401`)

### M11 · Verified dish reviews, owner replies & moderation queue

| | |
|---|---|
| Endpoints | `POST /api/v1/orders/:orderId/reviews` (auth customer) `{ dishId, stars 1–5, comment? ≤500 }` → `201` DishReview; `PATCH /api/v1/reviews/:reviewId/reply` `{ comment 1–500 }` (kitchen owner or ADMIN); `GET /api/v1/admin/dish-reviews?status=&flagged=` and `PATCH /api/v1/admin/dish-reviews/:id` `{ action: 'HIDE' | 'RESTORE', note? ≤300 }`; `GET /api/v1/admin/reports?status=&targetType=` and `PATCH /api/v1/admin/reports/:id` `{ status: 'REVIEWED' | 'RESOLVED' | 'DISMISSED', note? }` |
| Review rules | Only the customer who placed the order can review; the order must be `DELIVERED`; `dishId` must belong to that order; one review per `(orderId, dishId)` (duplicate → `409`); reviews are created `VISIBLE` and never replace delivered-order history |
| Auto-flagging | After a review or report changes, refresh the dish flag: flag when ≥5 visible verified reviews in the last 30 days average `< 2.5`, or when ≥3 pending `DISH_REVIEW` reports target visible reviews from that 30-day window; flag reason and timestamp are stored, cleared when conditions no longer hold, and `flaggedAt` is preserved while still flagged |
| Owner replies | Kitchen owner of the dish's kitchen (or ADMIN) can publicly reply to a visible review; hidden reviews reject replies (`400`); owner reply is editable in place and shown with the review |
| Moderation | Admin hide/restore sets `status` (`VISIBLE`/`HIDDEN`), `moderationNote`, `moderatedById`, `moderatedAt`; hidden reviews disappear from public ratings/recent reviews and cannot be replied to, but remain in the moderation record; reports support `DISH_REVIEW` target and triage `PENDING → REVIEWED → RESOLVED/DISMISSED`, refreshing dish flags |
| UI | `/kitchens/:slug` shows verified rating stars/counts and recent reviews with dish name/owner replies, plus a report action; `/orders/:id` shows a review form for each unreviewed delivered item and existing reviews incl. hidden status; `/kitchen` shows owner reply/edit-reply controls and flagged dish "Needs attention" hints in `DishManager`; `/admin` adds reports triage, flagged dishes and review hide/restore controls |

- **Acceptance criteria:**
  - [x] Non-customer, non-delivered order, foreign dish and duplicate review are rejected; customer can review each delivered dish once
  - [x] Public kitchen detail exposes rating avg/count and recent visible reviews; hidden reviews are excluded
  - [x] Owner reply works for the dish's kitchen owner, is editable, and is rejected for non-owners, hidden reviews and non-owner kitchens
  - [x] Low-rating (≥5 reviews, avg < 2.5) and report-spike (≥3 pending reports) auto-flag dishes; flag clears when data changes, and rating recalculates after hide/restore
  - [x] Admin report queue lists `DISH_REVIEW` reports and triage refreshes flags; hide/restore audit fields are stored; `ReportTarget` and schema migrations applied without reset

**Cut list status:** owner dashboard + 10 s polling shipped (cuts ① ② not needed); kitchen/dish create-edit endpoints **shipped** (cut ③ not taken — upgraded); self-service kitchen onboarding with admin approval shipped (M10); dish reviews, owner replies, admin reports/moderation and dish auto-flagging shipped (M11); AI "why" + cache/usage logging unchanged from Phase 7.

**Related tests:** `apps/api/src/orders/order-state.spec.ts` (8 unit) · `apps/api/src/reviews/reviews.service.spec.ts` (review flagging/moderation unit) · `apps/api/src/social/social.service.spec.ts` (`DISH_REVIEW` reports/flag refresh unit) · `apps/api/test/marketplace.e2e-spec.ts` (38 e2e) · `apps/web/src/lib/address.spec.ts` (address validation/formatting unit tests).

---

## Demo Script (for viva — maps to features)

1. Register user A → **A1**
2. A uploads a recipe with photo → **B1**
3. Register/log in user B → **A2**
4. B finds A's recipe in list → **B4**, leaves rating + comment → **D3, D2**
5. B opens "What's in My Kitchen?", enters potato/onion/tomato/rice → **C1–C2**
6. B adds recipe to Wednesday dinner → **E2**
7. B generates grocery list, sees merged quantities → **F1–F2**
8. B clicks "I Tried This", uploads cooked photo → **D6**
9. A logs back in, sees B's comment/attempt → **A2, D2, D6**
10. B opens **AI Kitchen**, types "2 potatoes, 1 onion, some rice — quick", gets ranked picks + tip, adds one to Wednesday dinner → **C6, FR-8, E2**
11. B opens **Kitchens**, picks Spice Route Kitchen, adds Paneer Butter Masala × 1 + Aloo Paratha × 2, clicks **Proceed to checkout**, adds a structured delivery address (saves it to the address book) and places the COD order (₹372); B manages it at **Saved addresses** (`/addresses`, sets default) → **M1–M4, M7, FR-9**
12. `demo_chef` logs in → `/kitchen`, closes/reopens the kitchen, adds a dish with an uploaded photo, marks it sold out, then advances Accept order → Start preparing → Mark ready → Send for delivery → Mark delivered while B watches `/orders/:id` stepper + timeline update → **M2, M5–M6, M8, FR-9**
13. `demo_admin` logs in → `/admin`, views stats, approves/rejects a pending kitchen (with a note), filters orders by status, advances/cancels an order, opens any kitchen's menu manager, and promotes/demotes or bans/unbans a test user → **M9, FR-9**
14. A fresh signed-in user opens `/kitchen`, clicks **Open a kitchen**, fills name/area/tagline and uploads a cover; the kitchen is `PENDING` and hidden from `/kitchens`; they add a dish, `demo_admin` approves it, then they open it and it appears publicly → **M6, M8–M10, FR-9**
15. Customer B reviews a delivered dish from their order (stars + comment) → **M11, FR-9.17**; kitchen owner sees the review and replies, admin flags/triages a `DISH_REVIEW` report or hides/restores a review, and the dish rating/count updates on `/kitchens/:slug` → **M11, FR-9.18–FR-9.21**

---

*End of features specification. See [SCHEMA.md](SCHEMA.md) for data model backing these features.*
