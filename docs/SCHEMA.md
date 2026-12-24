# Database Schema Design

**Project:** RecipeHub  
**DB:** PostgreSQL 16 · **ORM:** Prisma  
**Companion docs:** [SRS.md](SRS.md) §7 · [FEATURES.md](FEATURES.md) · [TECH_STACK.md](TECH_STACK.md) · [DESIGN.md](DESIGN.md)

---

## 1. Design Principles

1. **Relational integrity** — FKs + composite unique constraints prevent duplicate likes/ratings/favorites at the DB level.
2. **Soft delete** — user content (`Recipe`, `Comment`) uses `deletedAt` instead of hard delete; recoverable and auditable.
3. **Catalog pattern** — `ingredients`, `categories`, `cuisines` are lookup tables so search joins are fast and names stay consistent.
4. **Alias layer** — `ingredientAliases` powers "aloo → potato" normalization for the search engine.
5. **Timestamps everywhere** — `createdAt` / `updatedAt` on every table (Prisma `@updatedAt`).
6. **IDs** — `uuid` (v4) primary keys via `gen_random_uuid()` / Prisma `uuid` default — safer for public URLs than sequential ints.

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    User ||--o{ Recipe : authors
    User ||--o{ Comment : writes
    User ||--o{ Rating : rates
    User ||--o{ Like : likes
    User ||--o{ Favorite : favorites
    User ||--o{ Follow : "follows"
    User ||--o{ CookedAttempt : posts
    User ||--o{ MealPlan : owns
    User ||--o{ GroceryList : owns
    User ||--o{ Report : files
    User ||--o{ RefreshToken : has

    Recipe ||--o{ RecipeIngredient : has
    Recipe ||--o{ Instruction : has
    Recipe ||--o{ Comment : receives
    Recipe ||--o{ Rating : receives
    Recipe ||--o{ Like : receives
    Recipe ||--o{ Favorite : receives
    Recipe ||--o{ CookedAttempt : receives
    Recipe ||--o{ MealEntry : plannedAs
    Recipe }o--|| Category : "category"
    Recipe }o--|| Cuisine : "cuisine"

    Ingredient ||--o{ RecipeIngredient : usedIn
    Ingredient ||--o{ IngredientAlias : has
    Ingredient ||--o{ GroceryItem : listedAs

    Comment ||--o{ Comment : "replies (parentId)"

    MealPlan ||--o{ MealEntry : contains
    MealPlan ||--|| GroceryList : "generates"

    GroceryList ||--o{ GroceryItem : contains
```

---

## 3. Enums (Prisma `enum`)

```prisma
enum Role        { USER  ADMIN }
enum Visibility  { PUBLIC  PRIVATE }
enum MealSlot    { BREAKFAST  LUNCH  DINNER }
enum ReportTarget { RECIPE  COMMENT  DISH_REVIEW }
enum ReportStatus  { PENDING  REVIEWED  RESOLVED  DISMISSED }
enum DishReviewStatus { VISIBLE  HIDDEN }
enum GroceryItemSource { GENERATED  MANUAL }
enum KitchenStatus     { PENDING  APPROVED  REJECTED }
enum OrderStatus       { PLACED  ACCEPTED  PREPARING  READY  OUT_FOR_DELIVERY  DELIVERED  CANCELLED }
```

---

## 4. Tables

### 4.1 `users`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | text | PK | uuid string assigned by the app |
| name | varchar(50) | NOT NULL | display name |
| username | varchar(30) | NOT NULL, UNIQUE | `a-z0-9_`, indexed |
| email | varchar(255) | NOT NULL, UNIQUE | lowercased before save |
| passwordHash | varchar(255) | NOT NULL | scrypt (`PasswordHasher` from `@nestjs/authentication`) |
| bio | varchar(500) | NULL | |
| avatarUrl | varchar(500) | NULL | Cloudinary |
| interests | text[] | NULL, default '{}' | cooking tags e.g. `{indian,dessert}` |
| role | Role | NOT NULL, default USER | |
| isBanned | boolean | NOT NULL, default false | banned users cannot log in, use access tokens or refresh |
| banReason | varchar(300) | NULL | optional admin note shown on the admin user card |
| bannedAt | timestamptz | NULL | set when banned, cleared on unban |
| createdAt / updatedAt | timestamptz | NOT NULL | |

**Indexes:** `UNIQUE(username)`, `UNIQUE(email)`  
**Relations:** authors recipes, comments, ratings, likes, favorites, follows, attempts, meal plans, grocery lists, reports, refresh tokens.  
**Ban behaviour:** `UsersRepository.findById` returns `null` for banned users (JWT auth fails 401), `CredentialsService.verify` rejects banned login, and banning revokes all `refresh_tokens` for the user (`revoked = true`). Admin role/ban guardrails: no self role change/self ban, and cannot demote/ban the final other admin.

---

### 4.2 `refresh_tokens`

Refresh-token storage matches the `RefreshTokenStore` contract of `@nestjs/authentication`: the PK `id` **is** the sha256 hash of the cookie token (raw token never stored), and one *family* per login session enables rotation with reuse detection.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | text | PK | sha256(token) — lookup key and primary key |
| familyId | text | NOT NULL, indexed | one family per issued session |
| userId | text | FK → users.id, ON DELETE CASCADE | |
| expiresAt | timestamptz | NOT NULL | per-token expiry (7 days) |
| familyExpiresAt | timestamptz | NOT NULL, indexed | absolute family lifetime (7 days) |
| usedAt | timestamptz | NULL | set when rotated |
| revoked | boolean | NOT NULL, default false | set on logout / reuse detection |
| claims | jsonb | NULL | optional custom claims |
| createdAt | timestamptz | NOT NULL | |

**Indexes:** `familyId`, `userId`, `familyExpiresAt`  
**Rotation:** on refresh → mark old `usedAt`, insert new token in same family (row-locked, `FOR UPDATE` on family rows in id order).  
**Reuse detection:** presenting an already-`usedAt`/`revoked` token revokes the whole family → subsequent refreshes return `401`.

---

### 4.3 `categories`

| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK |
| name | varchar(40) | NOT NULL, UNIQUE |
| slug | varchar(40) | NOT NULL, UNIQUE |
| imageUrl | varchar(500) | nullable — home-page CategoryCard image |
| createdAt / updatedAt | timestamptz | NOT NULL |

Seed: `breakfast, lunch, dinner, dessert, snack, beverage` (each with an Unsplash cover image)

### 4.4 `cuisines`

Same shape as `categories`.  
Seed: `indian, chinese, italian, mexican, continental, south-indian, north-indian, asian, american, other`

> *Alternative considered:* Postgres ENUM for category/cuisine — rejected because lookup tables allow adding cuisines without a migration and match the SRS requirement for a Categories entity.

---

### 4.5 `recipes`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| userId | uuid | FK → users.id, ON DELETE CASCADE | author |
| title | varchar(120) | NOT NULL | |
| slug | varchar(160) | NOT NULL, UNIQUE | `veg-pulao-a3f2` (title + short random) |
| description | varchar(2000) | NOT NULL | |
| coverImageUrl | varchar(500) | NULL | Cloudinary |
| prepTimeMin | int | NOT NULL, 0–1440 | check ≥ 0 |
| cookTimeMin | int | NOT NULL, 0–1440 | check ≥ 0 |
| servings | int | NOT NULL, 1–50 | base servings for scaling |
| kcalPerServing | int | NOT NULL, default 0 | author-entered kcal per serving — feeds planner nutrition summary |
| proteinPerServing | int | NOT NULL, default 0 | author-entered grams per serving — feeds planner nutrition summary |
| categoryId | uuid | FK → categories.id, RESTRICT | |
| cuisineId | uuid | FK → cuisines.id, RESTRICT | |
| visibility | Visibility | NOT NULL, default PUBLIC | |
| isVeg | boolean | NOT NULL, default true | drives veg filter (derived from ingredients at write time — set explicitly by author) |
| likeCount | int | NOT NULL, default 0 | denormalized counter |
| commentCount | int | NOT NULL, default 0 | denormalized |
| favoriteCount | int | NOT NULL, default 0 | denormalized |
| ratingSum | bigint | NOT NULL, default 0 | Σ stars — avg = ratingSum / ratingCount |
| ratingCount | int | NOT NULL, default 0 | |
| deletedAt | timestamptz | NULL | soft delete |
| createdAt / updatedAt | timestamptz | NOT NULL | |

**Indexes:**
- `UNIQUE(slug)`
- `(userId)` — my recipes
- `(visibility, deletedAt, createdAt DESC)` — main list
- `GIN(to_tsvector('english', title || ' ' || description))` — full-text search
- `category`, `cuisine`, `isVeg` composite as needed: `(visibility, deletedAt, cuisineId)`

> **Denormalized counters** (`likeCount`, `ratingSum`, …) updated inside the same transaction as the like/rating insert — avoids `COUNT(*)` on every detail view. Documented trade-off: counters rebuilt from source tables if drift ever occurs.

---

### 4.6 `ingredients`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| name | varchar(60) | NOT NULL, UNIQUE | canonical display: "Potato" |
| normalizedName | varchar(60) | NOT NULL, UNIQUE | lowercase, trimmed — join key |
| category | varchar(40) | NULL | vegetable, dairy, grain, spice… |
| isVeg | boolean | NOT NULL, default true | |
| isStaple | boolean | NOT NULL, default false | excluded from Match% denominator (salt, water, oil, sugar) |
| createdAt / updatedAt | timestamptz | NOT NULL | |

**Indexes:** `UNIQUE(normalizedName)`; `pg_trgm` GIN on `name` for fuzzy typeahead.

**Seed size:** ≥ 150 rows covering common Indian + global cooking ingredients.

---

### 4.7 `ingredient_aliases`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| ingredientId | uuid | FK → ingredients.id, ON DELETE CASCADE | |
| alias | varchar(60) | NOT NULL, UNIQUE | lowercase: "aloo", "potatoes", "urad dal" |

**Purpose:** normalize user input before search: alias → ingredientId.  
**Indexes:** `UNIQUE(alias)`, `ingredientId`.

---

### 4.8 `recipe_ingredients`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| recipeId | uuid | FK → recipes.id, ON DELETE CASCADE | |
| ingredientId | uuid | FK → ingredients.id, RESTRICT | catalog link |
| nameOverride | varchar(60) | NULL | free-text display if author wrote custom name |
| quantity | numeric(8,2) | NOT NULL, > 0 | |
| unit | varchar(20) | NOT NULL | g, kg, ml, l, tsp, tbsp, cup, piece, pinch, to-taste |
| isOptional | boolean | NOT NULL, default false | |
| isStaple | boolean | NOT NULL, default false | snapshot from ingredient at write |
| position | int | NOT NULL, default 0 | display order |

**Indexes:** `(recipeId, position)`, `(ingredientId)` — reverse lookup "recipes using X"

**Match% denominator** = rows where `isStaple = false`.

---

### 4.9 `instructions`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| recipeId | uuid | FK → recipes.id, ON DELETE CASCADE | |
| stepNumber | int | NOT NULL | 1-based |
| text | varchar(2000) | NOT NULL | |
| imageUrl | varchar(500) | NULL | optional step photo |

**UNIQUE(recipeId, stepNumber)**

---

### 4.10 `likes`

| Column | Type | Constraints |
|---|---|---|
| userId | uuid | PK part, FK → users.id ON DELETE CASCADE |
| recipeId | uuid | PK part, FK → recipes.id ON DELETE CASCADE |
| createdAt | timestamptz | NOT NULL |

**PK (userId, recipeId)** — DB-level duplicate prevention.  
**Index:** `(recipeId)` for count queries (counters make this rare).

---

### 4.11 `favorites`

Identical shape to `likes` (composite PK + createdAt).

---

### 4.12 `ratings`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| userId | uuid | PK part, FK CASCADE | |
| recipeId | uuid | PK part, FK CASCADE | |
| stars | smallint | NOT NULL, CHECK 1–5 | |
| review | varchar(1000) | NULL | |
| createdAt | timestamptz | NOT NULL | |
| updatedAt | timestamptz | NOT NULL | |

**UNIQUE(userId, recipeId)** — upsert on re-rate.  
Recipe `ratingSum`/`ratingCount` updated transactionally on insert/update/delete.

**Weighted display score** (computed, not stored):

```
m = 5            // minimum votes constant
C = 3.5          // global mean constant
R = ratingSum / ratingCount
v = ratingCount
weighted = (v/(v+m)) * R + (m/(v+m)) * C
```

---

### 4.13 `comments`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| recipeId | uuid | FK → recipes.id ON DELETE CASCADE | |
| userId | uuid | FK → users.id ON DELETE CASCADE | |
| parentId | uuid | NULL, FK → comments.id ON DELETE CASCADE | one-level replies only (parent must have `parentId IS NULL`) |
| body | varchar(1000) | NOT NULL | |
| deletedAt | timestamptz | NULL | tombstone: body shown as "[deleted]" |
| createdAt / updatedAt | timestamptz | NOT NULL | |

**Indexes:** `(recipeId, createdAt DESC)`, `userId`.

---

### 4.14 `follows`

| Column | Type | Constraints |
|---|---|---|
| followerId | text | PK part, FK → users CASCADE |
| followingId | text | PK part, FK → users CASCADE |
| createdAt | timestamptz | NOT NULL |

**PK (followerId, followingId)** · **CHECK (followerId <> followingId)** — no self-follow · index on `followingId`.

---

### 4.15 `cooked_attempts` ("I Tried This Recipe")

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| recipeId | uuid | FK → recipes CASCADE | |
| userId | uuid | FK → users CASCADE | |
| imageUrl | varchar(500) | NOT NULL | Cloudinary |
| note | varchar(500) | NULL | feedback |
| createdAt / updatedAt | timestamptz | NOT NULL | |

**Index:** `(recipeId, createdAt DESC)` · no uniqueness constraint (user may try multiple times).

---

### 4.16 `meal_plans`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| userId | uuid | FK → users CASCADE | |
| weekStart | date | NOT NULL | always a Monday |
| createdAt / updatedAt | timestamptz | NOT NULL | |

**UNIQUE(userId, weekStart)** — one plan per user per week.

---

### 4.17 `meal_entries`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| mealPlanId | uuid | FK → meal_plans CASCADE | |
| date | date | NOT NULL | must be within plan week (app-enforced) |
| slot | MealSlot | NOT NULL | BREAKFAST / LUNCH / DINNER |
| recipeId | uuid | FK → recipes RESTRICT | |
| servings | int | NOT NULL, 1–20 | scaling factor |
| completed | boolean | NOT NULL, default false | |
| createdAt / updatedAt | timestamptz | NOT NULL | |

**UNIQUE(mealPlanId, date, slot)** — one recipe per slot; `PUT` upserts (replace semantics, FR-5.5).

---

### 4.18 `grocery_lists`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| userId | uuid | FK → users CASCADE | |
| mealPlanId | uuid | NULL, FK → meal_plans SET NULL | generated from plan (NULL if standalone) |
| weekStart | date | NOT NULL | denormalized for quick lookup |
| createdAt / updatedAt | timestamptz | NOT NULL | |

**UNIQUE(userId, weekStart)** — one list per week (regen replaces items in transaction).

---

### 4.19 `grocery_items`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| groceryListId | uuid | FK → grocery_lists CASCADE | |
| ingredientId | uuid | NULL, FK → ingredients SET NULL | NULL when manual free-text item |
| name | varchar(60) | NOT NULL | display (manual items store name directly) |
| quantity | numeric(8,2) | NULL | NULL allowed for "as needed" items |
| unit | varchar(20) | NULL | |
| source | GroceryItemSource | NOT NULL, default GENERATED | MANUAL survives regeneration |
| checked | boolean | NOT NULL, default false | |
| position | int | NOT NULL, default 0 | |
| createdAt / updatedAt | timestamptz | NOT NULL | |

**Index:** `(groceryListId, position)`

**Origins:** not stored — computed at read time from the meal plan; each item knows which planned recipes need it (UI shows them in a hover tooltip "Needed for: …").

**Category grouping:** also not a column — the UI groups items by the linked ingredient's `category` (fallback: Pantry) into collapsible sections.

**Unit merge map (application-level, not DB):**

| Family | Units | Factor to base |
|---|---|---|
| mass | g, kg | base = g (kg × 1000) |
| volume | ml, l | base = ml (l × 1000) |
| volume (US) | tsp, tbsp, cup | base = tsp (tbsp=3, cup=48) — only merge within family |
| count | piece, slice, pinch | never converted; same unit only |
| free | to-taste, q.s. | never merged |

Same ingredient + same family → sum in base unit → display friendly (≥ 1000 base → larger unit). Cross-family → separate lines.

---

### 4.20 `reports`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| reporterId | uuid | FK → users CASCADE | |
| targetType | ReportTarget | NOT NULL | RECIPE / COMMENT / DISH_REVIEW |
| targetId | uuid | NOT NULL | polymorphic (FK enforced in app layer) |
| reason | varchar(500) | NOT NULL | |
| status | ReportStatus | NOT NULL, default PENDING | |
| createdAt / updatedAt | timestamptz | NOT NULL | |

**UNIQUE(reporterId, targetType, targetId)** — one report per user per target.  
**Index:** `(status, createdAt)` for admin queue.

---

### 4.21 `kitchens` *(Phase 9 — leader feedback)*

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| ownerId | uuid | FK → users CASCADE | the cook who runs the kitchen |
| name | varchar(80) | NOT NULL | |
| slug | varchar(80) | NOT NULL, UNIQUE | URL key (`/kitchens/:slug`) |
| area | varchar(60) | NOT NULL | locality shown on cards |
| tagline | varchar(200) | NULL | |
| imageUrl | varchar(500) | NULL | `/uploads/...` or remote |
| status | KitchenStatus | NOT NULL, default APPROVED | PENDING / APPROVED / REJECTED — public visibility and ordering require APPROVED; existing/seeded rows default APPROVED |
| reviewNote | varchar(300) | NULL | optional admin note on approval/rejection |
| reviewedAt | timestamptz | NULL | timestamp of last admin review (cleared when owner resubmits) |
| isOpen | boolean | NOT NULL, default true | closed kitchens are browsable but not orderable; new kitchens are created closed |
| createdAt / updatedAt | timestamptz | NOT NULL | |

**Indexes:** `(isOpen)`, `(status)`.

> **Moderation & onboarding (FR-9.13–FR-9.14):** any signed-in user can create a kitchen through `POST /kitchens`; `slug` is derived from `name` and made unique with a numeric (`-2…-50`) or random suffix. New kitchens start with `status = PENDING`, `isOpen = false` and `ownerId = caller`; no role upgrade is required. Owners can edit their kitchen/menu while pending, and editing a `REJECTED` kitchen resets it to `PENDING`, clears `reviewNote`/`reviewedAt`, and keeps it closed. Admins review via `PATCH /admin/kitchens/:id/review` (`APPROVED`/`REJECTED`, optional note); rejection closes the kitchen, approval does not auto-open it. The public list filters `status = APPROVED`; orders and owner open attempts are rejected for non-approved kitchens.

### 4.22 `dishes`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| kitchenId | uuid | FK → kitchens CASCADE | |
| name | varchar(80) | NOT NULL | |
| description | varchar(300) | NULL | |
| category | varchar(40) | NOT NULL, default `Main Course` | menu section on the public kitchen page (e.g. Starters, Rice & Biryani, Desserts) |
| priceCents | integer | NOT NULL | paise (₹1 = 100) — never floats |
| prepTimeMin | integer | NOT NULL, default 20 | |
| isVeg | boolean | NOT NULL, default true | veg/non-veg marker |
| available | boolean | NOT NULL, default true | hidden from the public menu when false |
| imageUrl | varchar(500) | NULL | |
| flaggedForReview | boolean | NOT NULL, default false | auto-flag when recent visible ratings are poor or pending review reports spike |
| flagReason | varchar(300) | NULL | human-readable reason for the current flag |
| flaggedAt | timestamptz | NULL | when current flag was raised (preserved while still flagged) |
| createdAt / updatedAt | timestamptz | NOT NULL | |

**Indexes:** `(kitchenId, available)`, `(flaggedForReview)`.

### 4.23 `orders`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| userId | uuid | FK → users CASCADE | customer |
| kitchenId | uuid | FK → kitchens CASCADE | |
| status | OrderStatus | NOT NULL, default PLACED | lifecycle below; guarded transitions in app |
| address | varchar(300) | NOT NULL | one-line delivery address snapshot derived from the structured fields below |
| recipientName | varchar(80) | NULL | recipient name snapshot (new orders always populate; nullable for pre-upgrade rows) |
| phone | varchar(15) | NULL | 10-digit Indian mobile snapshot |
| pincode | varchar(10) | NULL | 6-digit PIN snapshot |
| line1 | varchar(150) | NULL | flat / house / building |
| line2 | varchar(200) | NULL | street / area |
| landmark | varchar(100) | NULL | optional landmark |
| city | varchar(80) | NULL | |
| state | varchar(80) | NULL | |
| note | varchar(300) | NULL | optional note for the kitchen |
| subtotalCents | integer | NOT NULL | Σ item price × qty at placement |
| deliveryFeeCents | integer | NOT NULL, default 0 | flat 2500 (₹25) when items exist |
| totalCents | integer | NOT NULL | subtotal + delivery |
| placedAt | timestamptz | NOT NULL, default now() | |
| updatedAt | timestamptz | NOT NULL | |

**Indexes:** `(userId, placedAt)` — customer's orders; `(kitchenId, status)` — owner's queue.

### 4.24 `order_items`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| orderId | uuid | FK → orders CASCADE | |
| dishId | uuid | FK → dishes SET NULL | nullable so dish deletions never break order history |
| name | varchar(80) | NOT NULL | snapshot of dish name at placement |
| priceCents | integer | NOT NULL | snapshot of unit price at placement |
| quantity | integer | NOT NULL | 1–20 (DTO) |

**Index:** `(orderId)`.

### 4.25 `order_status_events`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| orderId | uuid | FK → orders CASCADE | |
| status | OrderStatus | NOT NULL | status reached at `createdAt` |
| createdAt | timestamptz | NOT NULL, default now() | timestamp shown on the tracking stepper + timeline |

**Index:** `(orderId, createdAt)`.

### 4.26 `addresses` (saved address book)

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| userId | uuid | FK → users CASCADE | owner of the saved address |
| label | varchar(30) | NOT NULL, default `Home` | Home / Work / Other |
| fullName | varchar(80) | NOT NULL | recipient name |
| phone | varchar(15) | NOT NULL | `/^[6-9][0-9]{9}$/` |
| pincode | varchar(10) | NOT NULL | `/^[1-9][0-9]{5}$/` |
| line1 / line2 | varchar(150) / varchar(200) | NOT NULL | flat/building + street/area |
| landmark | varchar(100) | NULL | optional |
| city / state | varchar(80) | NOT NULL | |
| isDefault | boolean | NOT NULL, default false | first address auto-default; setting one default unsets others; deleting default promotes newest |
| createdAt / updatedAt | timestamptz | NOT NULL | |

**Index:** `(userId)`. Max 10 per user enforced in app (`MAX_SAVED_ADDRESSES`).

> **Pricing & snapshots:** totals are always computed server-side from live dish rows; `order_items` keep the purchased name/price and `orders` keep the structured address snapshot so later menu or address-book edits never change past orders. Duplicate dish lines are merged and an order is capped at 20 lines.
>
> **Order lifecycle (FR-9.7):** `PLACED → ACCEPTED → PREPARING → READY → OUT_FOR_DELIVERY → DELIVERED`; `CANCELLED` reachable from `PLACED`/`ACCEPTED` (owner or `ADMIN`) and from `PLACED` only (customer). Transitions are applied with `updateMany({ where: { id, status: from } })` and an appended `OrderStatusEvent` inside a transaction in `apps/api/src/orders/`, so a stale or concurrent transition fails with 400 instead of overwriting.
>
> **Applied migrations:** `20261219073000_cloud_kitchen` (enum + 4 tables + 6 indexes/FKs), `20261221000000_marketplace_addresses_admin` (dish category, structured order address columns, `addresses`, `order_status_events`, backfilled history for existing orders), `20261221010000_admin_moderation` (`KitchenStatus` enum, kitchen `status`/`review_note`/`reviewed_at` + status index, user `is_banned`/`ban_reason`/`banned_at`), `20261222090000_dish_reviews_moderation` (`DishReviewStatus` enum, `ReportTarget.DISH_REVIEW`, `dish_reviews`, dish flag columns/index) and `20261222091000_dish_review_replies` (owner reply columns) — all deployed to the populated demo DB via `prisma migrate deploy` with no reset; existing users/recipes/kitchens intact (existing kitchens default to `APPROVED`, users not banned, dishes unflagged). Seed adds 2 kitchens, 11 dishes, 1 sample order with structured address + 3 status events.

### 4.27 `dish_reviews`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| orderId | uuid | FK → orders CASCADE | verified purchase order |
| dishId | uuid | FK → dishes CASCADE | reviewed dish |
| kitchenId | uuid | FK → kitchens CASCADE | denormalized for owner queries |
| userId | uuid | FK → users CASCADE | customer who placed the order |
| stars | integer | NOT NULL, CHECK 1–5 | integer stars |
| comment | varchar(500) | NULL | optional review text |
| ownerReply | varchar(500) | NULL | kitchen owner's public reply (applied via 091000 migration) |
| ownerRepliedAt | timestamptz | NULL | reply timestamp |
| status | DishReviewStatus | NOT NULL, default VISIBLE | VISIBLE / HIDDEN |
| moderationNote | varchar(300) | NULL | admin moderation note |
| moderatedById | uuid | FK → users SET NULL | moderator user; relation `DishReviewModerator` |
| moderatedAt | timestamptz | NULL | last moderation time |
| createdAt / updatedAt | timestamptz | NOT NULL | |

**UNIQUE(orderId, dishId)** — one review per delivered order's dish.  
**Indexes:** `(dishId, status, createdAt)`, `(kitchenId, status)`, `(status, createdAt)`, `(userId)`.

> **Review & moderation rules (FR-9.17–FR-9.21):** a review is allowed only for the customer's own `DELIVERED` order and a dish that belongs to that order; duplicates return `409`. Public dish ratings/recent reviews only use `status = VISIBLE`. Admins hide/restore reviews (`status`, note, moderator, timestamp) rather than deleting them. The kitchen owner can reply to/edit a reply on a visible review of their kitchen. Dish flags are refreshed after review/report changes: flag when ≥ 5 visible reviews in 30 days have average < 2.5, or ≥ 3 pending `DISH_REVIEW` reports target its visible reviews in 30 days; the flag clears when neither holds and `flaggedAt` is preserved while still flagged.

---

## 5. Relationship Summary

| Relationship | Type | Enforced by |
|---|---|---|
| User → Recipes | 1 : N | `recipes.userId` FK |
| Recipe → RecipeIngredients | 1 : N | FK + cascade |
| Recipe → Instructions | 1 : N | FK + cascade, unique step |
| Ingredient → RecipeIngredients | 1 : N | FK (RESTRICT — can't delete used ingredient) |
| User ↔ User (follow) | M : N | `follows` composite PK |
| User ↔ Recipe (like/fav/rate) | M : N | join tables, composite PKs |
| Recipe → Comments | 1 : N | FK; comment → comment (reply) self-FK |
| MealPlan → MealEntries | 1 : N | FK + unique (plan,date,slot) |
| MealPlan → GroceryList | 1 : 0..1 | FK on grocery_lists |
| GroceryList → GroceryItems | 1 : N | FK + cascade |
| User → Kitchens | 1 : N | `kitchens.ownerId` FK |
| Kitchen → Dishes | 1 : N | FK + cascade |
| Kitchen → Orders | 1 : N | FK + cascade |
| User → Orders | 1 : N | `orders.userId` FK |
| Order → OrderItems | 1 : N | FK + cascade |
| Order → OrderStatusEvents | 1 : N | FK + cascade |
| User → Addresses | 1 : N | `addresses.userId` FK + cascade (max 10 in app) |
| Dish → OrderItems | 1 : N | FK from `order_items.dishId`, nullable, `SET NULL` on dish delete |
| Order / Dish / Kitchen / User → DishReviews | 1 : N | FKs on `dish_reviews` with unique `(orderId, dishId)`; moderator FK `SET NULL` |
| User → DishReview moderation | 1 : N (optional) | `dish_reviews.moderatedById` FK `SET NULL` |

---

## 6. Migration Strategy (Prisma)

1. **Schema lives in** `apps/api/prisma/schema.prisma` — single source of truth.
2. **Dev workflow:**
   ```bash
   npx prisma migrate dev --name init        # create + apply migration
   npx prisma generate                        # regenerate client
   npx prisma db seed                         # seed catalog + demo data
   ```
3. **Production:** `npx prisma migrate deploy` (applies pending migrations, never drops).
4. **Rules:**
   - Never edit an applied migration — create a new one.
   - Additive changes preferred (new column nullable/defaulted) to avoid data loss.
   - Enums extended via `ALTER TYPE ... ADD VALUE` (Prisma handles when using `migrate dev`).
   - **Live-data additive migrations:** `prisma migrate deploy` can ship new tables/columns to a populated demo DB without a reset (as with `20261219073000_cloud_kitchen`: `ADD COLUMN IF NOT EXISTS` guards for pre-existing recipe nutrition columns + generated DDL for the new enum/tables — resolved prior drift, kept all users/recipes).
   - `pg_trgm` extension enabled in first migration: `CREATE EXTENSION IF NOT EXISTS pg_trgm;` via `@@map` custom migration or `init` migration.
5. **Seed** (`prisma/seed.mjs`): 4 demo users (`demo_chef`, `demo_baker`, `demo_grill` + admin `demo_admin`, password `Demo1234!`) → 211 ingredients + 234 aliases → 6 categories / 10 cuisines → 103 recipes (38 catalog + 75 curated Indian dishes) with 1318 ingredient links + 490 instructions → 155 ratings + 150 likes + 38 comments + 15 cooked attempts, 6 follow edges → 4 current-week 7×3 meal plans (21 distinct dishes each) with generated grocery lists → 2 cloud kitchens, 11 categorised dishes, 1 sample order with structured address + 3 status events. See §9.

---

## 7. Prisma Schema Sketch (key excerpts)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider   = "postgresql"
  url        = env("DATABASE_URL")
  extensions = [pg_trgm]
}

model User {
  id            String    @id @default(uuid())
  name          String    @db.VarChar(50)
  username      String    @unique @db.VarChar(30)
  email         String    @unique @db.VarChar(255)
  passwordHash  String    @map("password_hash")
  bio           String?   @db.VarChar(500)
  avatarUrl     String?   @map("avatar_url") @db.VarChar(500)
  interests     String[]  @default([])
  role          Role      @default(USER)
  isBanned      Boolean   @default(false) @map("is_banned")
  banReason     String?   @map("ban_reason") @db.VarChar(300)
  bannedAt      DateTime? @map("banned_at")
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt

  recipes       Recipe[]
  likes         Like[]
  favorites     Favorite[]
  ratings       Rating[]
  comments      Comment[]
  attempts      CookedAttempt[]
  mealPlans     MealPlan[]
  groceryLists  GroceryList[]

  @@map("users")
}

model Recipe {
  id            String     @id @default(uuid())
  userId        String     @map("user_id")
  title         String     @db.VarChar(120)
  slug          String     @unique @db.VarChar(160)
  description   String     @db.VarChar(2000)
  coverImageUrl String?    @map("cover_image_url")
  prepTimeMin   Int        @map("prep_time_min")
  cookTimeMin   Int        @map("cook_time_min")
  servings      Int
  categoryId    String     @map("category_id")
  cuisineId     String     @map("cuisine_id")
  visibility    Visibility @default(PUBLIC)
  isVeg         Boolean    @default(true) @map("is_veg")
  likeCount     Int        @default(0) @map("like_count")
  commentCount  Int        @default(0) @map("comment_count")
  favoriteCount Int        @default(0) @map("favorite_count")
  ratingSum     BigInt     @default(0) @map("rating_sum")
  ratingCount   Int        @default(0) @map("rating_count")
  deletedAt     DateTime?  @map("deleted_at")
  createdAt     DateTime   @default(now())
  updatedAt     DateTime   @updatedAt

  author        User       @relation(fields: [userId], references: [id], onDelete: Cascade)
  category      Category   @relation(fields: [categoryId], references: [id])
  cuisine       Cuisine    @relation(fields: [cuisineId], references: [id])
  ingredients   RecipeIngredient[]
  instructions  Instruction[]
  comments      Comment[]
  ratings       Rating[]
  attempts      CookedAttempt[]
  mealEntries   MealEntry[]

  @@index([visibility, deletedAt, createdAt(sort: Desc)])
  @@index([userId])
  @@map("recipes")
}

model Ingredient {
  id             String            @id @default(uuid())
  name           String            @unique @db.VarChar(60)
  normalizedName String            @unique @map("normalized_name") @db.VarChar(60)
  category       String?           @db.VarChar(40)
  isVeg          Boolean           @default(true) @map("is_veg")
  isStaple       Boolean           @default(false) @map("is_staple")
  createdAt      DateTime          @default(now())
  updatedAt      DateTime          @updatedAt

  aliases        IngredientAlias[]
  recipeItems    RecipeIngredient[]
  groceryItems   GroceryItem[]

  @@map("ingredients")
}
```

*(Full schema to be written in `apps/api/prisma/schema.prisma` during Phase 1–2 — this sketch documents agreed naming: snake_case columns via `@map`, table names via `@@map`.)*

---

## 8. Search Queries (reference)

### 8.1 Ingredient match ranking (application-side, per-page candidates)

```sql
-- Step 1: candidate recipes containing ≥1 of the user's ingredient ids
SELECT DISTINCT r.*
FROM recipes r
JOIN recipe_ingredients ri ON ri.recipe_id = r.id
WHERE ri.ingredient_id = ANY($userIngredientIds)
  AND r.visibility = 'PUBLIC' AND r.deleted_at IS NULL
ORDER BY r.rating_sum NULLS LAST, r.created_at DESC
LIMIT 200;

-- Step 2: score candidates in app (or SQL aggregation):
--   matched = COUNT(*) FILTER (WHERE ri.ingredient_id = ANY($ids) AND NOT ri.is_staple)
--   total   = COUNT(*) FILTER (WHERE NOT ri.is_staple)
--   percent = matched * 100.0 / total
-- sort: percent DESC, weighted_rating DESC, created_at DESC
```

Scoring in application code keeps SQL simple; at ≤ 10k recipes, 200 candidates is plenty (NFR-4).

### 8.2 Full-text + trigram

```sql
-- text search
SELECT * FROM recipes
WHERE to_tsvector('english', title || ' ' || description) @@ plainto_tsquery('english', $q)
ORDER BY ts_rank(...) DESC;

-- fuzzy ingredient typeahead
SELECT * FROM ingredients
WHERE name % $q OR normalizedName LIKE $q || '%'
ORDER BY similarity(name, $q) DESC
LIMIT 20;
```

---

## 9. Seed Data Plan (demo-ready)

| Table | Seeded count |
|---|---|
| users | 3 demo cooks (`demo_chef`, `demo_baker`, `demo_grill`, password `Demo1234!`) + admin `demo_admin` (`seed_user_admin`, `ADMIN`, password `Demo1234!`, excluded from social/plan graphs); pre-existing `rajgupta` is kept and also gets a weekly plan |
| ingredients | 211 (incl. curated Indian additions like paneer, soya chaap, besan, jaggery, ker/sangri) |
| ingredient_aliases | 234 (aloo, pyaz, dhaniya, sooji, gobhi, lehsun, desi ghee…) |
| categories / cuisines | 6 / 10 (Breakfast 31, Lunch 35, Dinner 35, Dessert 1, Snack 1, Beverage 2) |
| recipes | 103 — 38 catalog recipes + **75 curated Indian dishes** (25 Breakfast / 25 Lunch / 25 Dinner; 10 overlap replaced in place) with local covers `/uploads/covers/indian-<slug>.jpg` |
| recipe_ingredients | 1318 links |
| instructions | 490 steps |
| likes | 150 seeded (2 per curated dish from the other demo cooks) |
| favorites | demo favorites are not seeded (real account rows preserved) |
| ratings | 155 seeded — 6 pinned testimonial reviews (`2026-01-01`) + 149 curated-dish ratings (12 with full reviews, pinned Mar 2026) |
| comments | 38 (19 top-level comments + one-level replies on every 4th curated dish) |
| follows | 6 edges (complete graph among the 3 demo cooks) |
| cooked_attempts | 15 "I Tried This" posts on curated dishes (photo = dish cover) |
| meal_plans + entries | 4 current-week plans (`rajgupta`, `demo_chef`, `demo_baker`, `demo_grill`): 7 days × 3 slots = 21 distinct, slot-correct dishes each; older seeded weeks remain in history |
| grocery_lists + items | 4 generated current-week lists (68–73 items each, scaled by entry servings and unit-merged) |
| reports | none seeded |
| dish_reviews | none seeded (created by verified customers; pending/hidden moderation state is exercised in e2e) |
| kitchens | 2 — Spice Route Kitchen (`demo_chef`, Koramangala, open, `APPROVED`), Mira's Bake House (`demo_baker`, Indiranagar, open, `APPROVED`); review fields are null/default |
| dishes | 11 — 6 + 5 (prices ₹79–₹249 in paise, prep 10–35 min, veg + non-veg); categories: Spice = Main Course / Rice & Biryani / Breakfast, Mira's = Desserts / Breads & Pizzas / Beverages / Breakfast / Main Course |
| orders + order_items | 1 sample order `seed_order_1` for `rajgupta` at Spice Route Kitchen — PREPARING, Paneer Butter Masala × 1 + Aloo Paratha × 2, subtotal 34700, delivery 2500, total 37200 (₹372), structured Koramangala/Bengaluru address snapshot |
| order_status_events | 3 seeded events for `seed_order_1`: PLACED (18 min ago), ACCEPTED (15 min ago), PREPARING (8 min ago) |
| addresses | none seeded — users create up to 10 saved addresses via `/addresses` or checkout `saveAddress` |

*Seed rows are idempotent: recipe content is upserted (never deleted), demo social rows are keyed deterministically (`seed_comment_*`, `seed_attempt_*`, unique `(user, recipe)` pairs), seeded plans/grocery lists are replaced only for the week being seeded (plan/entry/grocery ids include the week key so history survives re-seeds), and marketplace rows are delete-and-reinsert under their `seed_*` ids (sample order events cascade); user-created saved addresses, orders and uploaded dish images are preserved. Curated dish photo sources and licenses are in [IMAGE_CREDITS.md](IMAGE_CREDITS.md).*

---

*Related: [FEATURES.md](FEATURES.md) · [SRS.md](SRS.md) · [TECH_STACK.md](TECH_STACK.md)*
