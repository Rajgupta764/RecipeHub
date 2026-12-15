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
enum ReportTarget { RECIPE  COMMENT }
enum ReportStatus  { PENDING  REVIEWED  RESOLVED  DISMISSED }
enum GroceryItemSource { GENERATED  MANUAL }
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
| createdAt / updatedAt | timestamptz | NOT NULL | |

**Indexes:** `UNIQUE(username)`, `UNIQUE(email)`  
**Relations:** authors recipes, comments, ratings, likes, favorites, follows, attempts, meal plans, grocery lists, reports, refresh tokens.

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
| targetType | ReportTarget | NOT NULL | RECIPE / COMMENT |
| targetId | uuid | NOT NULL | polymorphic (FK enforced in app layer) |
| reason | varchar(500) | NOT NULL | |
| status | ReportStatus | NOT NULL, default PENDING | |
| createdAt / updatedAt | timestamptz | NOT NULL | |

**UNIQUE(reporterId, targetType, targetId)** — one report per user per target.  
**Index:** `(status, createdAt)` for admin queue.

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
   - `pg_trgm` extension enabled in first migration: `CREATE EXTENSION IF NOT EXISTS pg_trgm;` via `@@map` custom migration or `init` migration.
5. **Seed** (`prisma/seed.ts`): 5 users → 150+ ingredients + aliases → categories/cuisines → 30 recipes with ingredients/instructions → sample likes/ratings/comments → 1 meal plan + grocery list.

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

| Table | Count |
|---|---|
| users | 5 (1 admin, 4 cooks with avatars) |
| ingredients | 150+ |
| ingredient_aliases | 200+ (aloo, pyaz, dhaniya, potatoes, paneer… ) |
| categories / cuisines | 6 / 10 |
| recipes | 30 (mix of cuisines, times, veg/non-veg, 1–2 private) |
| recipe_ingredients | ~250 |
| instructions | ~240 |
| likes / favorites | ~120 combined |
| ratings | ~80 (varied stars) |
| comments | ~60 (with replies) |
| follows | ~20 edges |
| cooked_attempts | 8 |
| meal_plans + entries | 2 weeks for demo user |
| grocery_lists + items | 1 generated list |
| reports | 3 sample |

---

*Related: [FEATURES.md](FEATURES.md) · [SRS.md](SRS.md) · [TECH_STACK.md](TECH_STACK.md)*
