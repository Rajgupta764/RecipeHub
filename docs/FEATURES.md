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
| C. Smart Search | C1 Ingredient matching, C2 Match score + missing list, C3 Filters, C4 Text search, C5 Ingredient catalog | P4 |
| D. Social | D1 Like, D2 Comment, D3 Rating, D4 Favorite, D5 Follow feed, D6 I-Tried, D7 Share link, D8 Report | P5 |
| E. Meal Planner | E1 Week plan CRUD, E2 Add/replace meal, E3 Complete, E4 History | P6 |
| F. Grocery List | F1 Generate, F2 Aggregate + unit merge, F3 Check-off, F4 Manual items | P6 |
| G. Platform | G1 Pagination, G2 Error envelope, G3 Seed data, G4 Swagger, G5 Rate limiting | P1/P7 |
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
| Endpoint | `POST /api/v1/reports` `{ targetType: RECIPE\|COMMENT, targetId, reason }` |
| Returns | `201` → `{ reported: true }` · duplicate → `409` |

**Acceptance criteria:**
- [x] One report per user per target (unique constraint prevents spam)
- [x] Status starts `PENDING`
- [x] No public disclosure of reporter (response never echoes who reported)
- [ ] Admin moderation UI (P8)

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
- [x] 7×3 grid (desktop) / stacked day cards (mobile) — DESIGN §5.5
- [x] Each cell: recipe thumbnail, servings stepper (×N, 1–20), replace/remove/complete actions
- [x] Empty cell → dashed "+ Add" opens recipe picker modal (Search | Favorites tabs)
- [x] Empty week → "Plan your first meal" CTA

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
- [x] Checks persist across requests; progress bar `n/total` shown (terracotta fill)
- [x] Manual items (`source: MANUAL`) survive regeneration; GENERATED rows do not
- [x] `GET ?weekStart=` returns `404` until generated (no auto-create)
- [x] Each line shows originating recipes (FR-6.3, computed from the plan)
- [x] Owner-only mutations (`403` for others)

---

## Group G — Platform Features *(P1 + P7)*

| ID | Feature | Notes | Phase |
|---|---|---|---|
| G1 | Pagination | Cursor or offset; `meta { page, limit, total, totalPages }` on every list | P3 |
| G2 | Error envelope | `{ statusCode, message, error }` from global exception filter | P1 |
| G3 | Seed script | ≥ 30 recipes, ≥ 150 ingredients + aliases, ≥ 5 demo users, sample comments/ratings/plans — **critical for demos** | P1 skeleton, P7 full |
| G4 | Swagger | `/api/docs` open in dev; used for viva walkthrough | P1 |
| G5 | Rate limiting | `@nestjs/throttler` — global 100/min, auth 10/min | P7 |
| G6 | Health check | `GET /api/v1/health` → `{ status, db: ok }` | P1 |
| G7 | CORS + security headers | Helmet, origin = web app URL | P1 |

---

## Group H — Advanced / Optional *(Phase 8, only if time)*

| ID | Feature | Description | Depends on |
|---|---|---|---|
| H1 | AI recipe generator | Input ingredients → LLM (Gemini/OpenAI) returns structured recipe; user can save it as a real recipe | P3 recipe model |
| H2 | Ingredient image recognition | Upload fridge/ingredient photo → CV model (Google Vision / Gemini vision) → ingredient list → feed into C1 search | C1 |
| H3 | Nutrition calculator | Per-serving kcal/protein/carbs/fats — needs nutrition data source (USDA API or static table for common ingredients) | P3 |
| H4 | Smart cooking mode | Step-by-step fullscreen view with timers and progress bar — pure frontend | P3 |
| H5 | Multilingual (Hindi) | i18n UI strings + recipe `language` field; optional translated UI | P7 polish |
| H6 | Google login | OAuth 2.0 PKCE via `@nestjs/passport` + google strategy | P2 |
| H7 | Real-time notifications | Socket.IO for new comments/follows | P5 |
| H8 | Admin moderation UI | Reports queue with resolve/dismiss actions | D8 |

**Priority order if time runs short:** H4 → H1 → H3 → H5 → H6 → H2 → H7 → H8.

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

---

*End of features specification. See [SCHEMA.md](SCHEMA.md) for data model backing these features.*
