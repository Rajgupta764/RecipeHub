# Software Requirements Specification (SRS)

**Project:** RecipeHub — Smart Recipe Sharing & Food Management Platform  
**Version:** 1.0  
**Date:** December 2026  
**Type:** B.Tech CSE Final Year Project  
**Methodology:** Agile (phased delivery, see [ROADMAP.md](ROADMAP.md))

---

## 1. Introduction

### 1.1 Purpose
This document specifies the complete software requirements for RecipeHub — a full-stack web platform that helps users decide what to cook based on available ingredients, share recipes with a cooking community, plan weekly meals, and generate grocery lists automatically.

### 1.2 Scope
RecipeHub is a web application (responsive, mobile-friendly browser use) consisting of:

- A **React single-page application** (frontend)
- A **NestJS REST API** (backend)
- A **PostgreSQL database** (data persistence)
- **Cloudinary** (image storage)

In scope: user accounts, recipe management, ingredient-based recipe matching, social interaction, weekly meal planning, and grocery list generation.

Explicitly out of scope (v1): native mobile apps, real-time websockets, payments, multi-tenant businesses, push notifications, and offline mode.

### 1.3 Definitions, Acronyms & Abbreviations

| Term | Definition |
|---|---|
| RecipeHub | The application described in this document |
| Actor | A role that interacts with the system (see §3) |
| Match % | Percentage of a recipe's ingredients the user already has |
| Meal Slot | One of: breakfast, lunch, dinner |
| Staple ingredient | A common base ingredient (oil, salt, water, spices) excluded from match scoring |
| JWT | JSON Web Token (access + refresh authentication) |
| CRUD | Create, Read, Update, Delete |
| SRS | Software Requirements Specification |

### 1.4 Overview
Sections 2–8 cover overall description, actors, functional requirements, non-functional requirements, external interfaces, data requirements, and constraints. Functional requirements are numbered **FR-x.y**; non-functional requirements **NFR-x**. Traceability to features is maintained in [FEATURES.md](FEATURES.md).

---

## 2. Overall Description

### 2.1 Product Perspective
RecipeHub is a new system. It does not replace an existing product but competes with recipe-sharing sites (Cookpad, Cookbook Social) by differentiating on:

1. **Ingredient-first discovery** — "What can I cook with what I have?"
2. **Meal planning + grocery list** — a complete kitchen workflow, not just a recipe archive
3. **Community proof** — "I Tried This Recipe" photos that validate real-world results

### 2.2 User Classes and Characteristics

| User class | Description | Technical skill | Frequency of use |
|---|---|---|---|
| Home cook | Shares homemade recipes, wants followers and feedback | Low–medium | 2–4×/week |
| Food enthusiast | Discovers recipes, reviews, saves favorites, tries dishes | Low–medium | Daily (browsing) |
| Busy planner | Plans the week's meals and generates a shopping list | Low | 1×/week (planning) |

All three roles use the **same account** — a single user can be all three at different times. No separate registration types.

### 2.3 Operating Environment

| Aspect | Requirement |
|---|---|
| Client | Modern browser (Chrome, Firefox, Edge, Safari — latest 2 versions), responsive ≥ 360px width |
| Server | Node.js 20 LTS, Linux or Windows |
| Database | PostgreSQL 16 |
| Network | Standard HTTP/HTTPS; image uploads via Cloudinary |
| Deployment target | Render/Railway (API) + Vercel (web), or single Docker host |

### 2.4 Design and Implementation Constraints

- **C1** — Backend written in NestJS (TypeScript); frontend in React (TypeScript).
- **C2** — All data stored in PostgreSQL via Prisma ORM; no SQL written outside Prisma except migrations.
- **C3** — All API routes namespaced under `/api/v1`.
- **C4** — Passwords stored only as scrypt hashes; never logged or returned by any API.
- **C5** — Images stored on Cloudinary; the database stores URLs only.
- **C6** — Solo developer, 8–12 week timeline → phased delivery per [ROADMAP.md](ROADMAP.md).

### 2.5 Assumptions and Dependencies

- **A1** — Users have a modern browser and stable internet connection.
- **A2** — Cloudinary free tier (25 GB storage, 25 GB bandwidth/month) is sufficient for demo and evaluation.
- **A3** — English UI for v1; Hindi/multilingual deferred to optional Phase 8.
- **A4** — Ingredient matching uses a curated ingredient catalog + aliases, not computer vision (image recognition is optional Phase 8).
- **A5** — SMTP/email delivery (password reset) is deferred; v1 uses credentials only.

---

## 3. Actors and Use Cases

### 3.1 Actors

| Actor ID | Actor | Description |
|---|---|---|
| AC1 | Guest | Unauthenticated visitor — browses public recipes, search results, and recipe detail pages |
| AC2 | Registered User | Authenticated user — has full access to all features |
| AC3 | Admin | Reserved role for content moderation (reports queue); optional in v1, schema supports it |

### 3.2 Use Case Diagram (textual)

```
Guest
 ├─ UC-01  Register
 ├─ UC-02  Login
 ├─ UC-03  Browse/Search public recipes
 └─ UC-04  View recipe detail

Registered User (extends Guest)
 ├─ UC-05  Manage profile (view/edit/avatar)
 ├─ UC-06  Create / Edit / Delete own recipe
 ├─ UC-07  Set recipe visibility (public/private)
 ├─ UC-08  Search by available ingredients  ★ core
 ├─ UC-09  Like / Unlike recipe
 ├─ UC-10  Comment on recipe (reply to comment)
 ├─ UC-11  Rate recipe 1–5 stars + review
 ├─ UC-12  Favorite / Unfavorite recipe
 ├─ UC-13  Follow / Unfollow user
 ├─ UC-14  Post "I Tried This Recipe" (photo + note)
 ├─ UC-15  Report content
 ├─ UC-16  Create weekly meal plan (add/move/remove meals)
 ├─ UC-17  Generate grocery list from meal plan
 ├─ UC-18  Check off grocery items
 └─ UC-19  Logout

Admin (optional)
 └─ UC-20  Review reports / moderate content
```

### 3.3 Use Case Descriptions (key cases)

**UC-08 — Search by available ingredients** *(core use case)*

| Field | Value |
|---|---|
| Actor | Registered User (also allowed for Guests — read-only) |
| Precondition | User has entered ≥ 1 ingredient |
| Main flow | 1. User opens "What's in My Kitchen?" → 2. Enters/selects ingredients → 3. System normalizes names via ingredient catalog + aliases → 4. Queries recipes scoring each by matched/total non-staple ingredients → 5. Returns list sorted by Match % desc, then rating desc → 6. Each result shows matched count, missing ingredients, prep+cook time, veg/non-veg, cuisine |
| Alternative flow | 3a. Unknown ingredient → system suggests closest catalog match (fuzzy) or offers to use free-text token → 5a. Zero-match recipes omitted |
| Postcondition | Results displayed; user may apply filters (max time, veg, cuisine, category) |
| Acceptance | ≥ 1 result for catalog ingredients present in seed data; missing-ingredient list correct for every row |

**UC-16 — Create weekly meal plan**

| Field | Value |
|---|---|
| Precondition | Logged in |
| Main flow | 1. User opens Meal Planner for a selected week (Mon–Sun) → 2. Taps a day × slot cell → 3. Searches own favorites or all recipes → 4. Selects recipe + serving count → 5. Entry saved → 6. User may replace, remove, or mark completed |
| Postcondition | Grid shows all planned meals for the week; data queryable for grocery generation |

**UC-17 — Generate grocery list**

| Field | Value |
|---|---|
| Precondition | Meal plan has ≥ 1 entry |
| Main flow | 1. User clicks "Generate grocery list" → 2. System collects recipe_ingredients for all planned entries, scaled by servings → 3. Groups by ingredient → 4. Sums quantities, converting compatible units → 5. List created; user checks items while shopping |
| Postcondition | Grocery list persisted, editable, tied to the meal plan week |

---

## 4. Functional Requirements

### FR-1 — Authentication & Account Management

| ID | Requirement |
|---|---|
| FR-1.1 | System shall allow registration with name, unique username, unique email, and password (min 8 chars, ≥ 1 letter + ≥ 1 number) |
| FR-1.2 | System shall authenticate users with email or username + password and return a short-lived access JWT (15 min) |
| FR-1.3 | System shall issue a rotating refresh token stored in an httpOnly, SameSite=Strict cookie (7 days); concurrent refreshes presenting the just-rotated token within a short grace window shall receive the same new token instead of session revocation |
| FR-1.4 | System shall provide logout that revokes the current refresh token |
| FR-1.5 | System shall reject requests to protected routes without a valid access token (401) |
| FR-1.6 | System shall allow authenticated users to view and edit profile: display name, username, bio, cooking interests/tags |
| FR-1.7 | System shall allow users to upload and change profile avatar (Cloudinary) |
| FR-1.8 | System shall allow users to follow/unfollow other users; follower/following counts displayed on profiles |
| FR-1.9 | System shall never return password hashes in any API response |

### FR-2 — Recipe Management

| ID | Requirement |
|---|---|
| FR-2.1 | Authenticated users shall create recipes with: title, description, cover image, prep time, cook time, servings, cuisine, category, visibility |
| FR-2.2 | Recipe shall contain 1–50 ingredients, each with catalog ingredient (or free-text), quantity, unit, optional flag |
| FR-2.3 | Recipe shall contain ordered cooking instructions (step number + text, optional step image) |
| FR-2.4 | Users shall edit and delete their own recipes only (ownership enforced server-side) |
| FR-2.5 | Visibility shall be `PUBLIC` or `PRIVATE`; private recipes visible only to owner |
| FR-2.6 | System shall list recipes with pagination (20/page default), sorted by newest or popularity |
| FR-2.7 | System shall support recipe detail view: full ingredients, steps, author, ratings summary, image gallery |
| FR-2.8 | System shall store soft-deleted recipes (`deletedAt`) and exclude them from all reads |
| FR-2.9 | System shall accept image uploads (JPEG/PNG/WebP, ≤ 5 MB) via Cloudinary signed upload |

### FR-3 — Smart Ingredient-Based Search ★

| ID | Requirement |
|---|---|
| FR-3.1 | System shall accept a list of user-provided ingredients (catalog picks or typed text) |
| FR-3.2 | System shall normalize inputs using ingredient catalog aliases (synonyms, singular/plural, common Hindi names) |
| FR-3.3 | System shall compute `Match% = (matched non-staple ingredients / total non-staple ingredients) × 100` per recipe |
| FR-3.4 | System shall return, per result: matched count, total count, missing ingredients, Match% |
| FR-3.5 | System shall sort results by Match% desc, then average rating desc, then recency desc |
| FR-3.6 | System shall exclude recipes with 0 matched ingredients from default results |
| FR-3.7 | System shall support filters: max total time, veg/non-veg, cuisine, category |
| FR-3.8 | System shall support full-text search on recipe title/description (PostgreSQL FTS) |
| FR-3.9 | System shall support fuzzy ingredient matching (`pg_trgm`) for typed input |
| FR-3.10 | Response time for search shall be < 500 ms for datasets ≤ 10,000 recipes (see NFR-4) |

### FR-4 — Social Community

| ID | Requirement |
|---|---|
| FR-4.1 | Users shall like/unlike a recipe (one like per user per recipe) |
| FR-4.2 | Users shall comment on recipes and reply to comments (one level of nesting) |
| FR-4.3 | Users shall edit and delete their own comments |
| FR-4.4 | Users shall rate a recipe 1–5 stars with optional written review; one rating per user per recipe, updatable |
| FR-4.5 | System shall display average rating using weighted (Bayesian) formula and total rating count |
| FR-4.6 | Users shall favorite/save recipes to a personal list |
| FR-4.7 | Users shall follow/unfollow other users; a personalized "Following feed" shall show recipes from followed users |
| FR-4.8 | Users shall post an "I Tried This Recipe" entry: photo + optional note, attached to the recipe |
| FR-4.9 | Any user shall generate a public share link for a public recipe (`/recipes/:slug`) |
| FR-4.10 | Users shall report content (recipe, comment or dish review) with a reason; reports stored with status `PENDING → REVIEWED → RESOLVED/DISMISSED` |
| FR-4.11 | System shall prevent duplicate likes/favorites/ratings via composite unique constraints |
| FR-4.12 | System shall surface a public testimonials feed derived from substantial reviews (≥ 4 stars, ≥ 20 chars) on public recipes, newest first, for the home page |

### FR-5 — Weekly Meal Planner

| ID | Requirement |
|---|---|
| FR-5.1 | Users shall create a meal plan for a given week (identified by week-start date, Monday) |
| FR-5.2 | Users shall add a recipe to any day × slot (breakfast/lunch/dinner) with a serving count |
| FR-5.3 | Users shall replace or remove an entry |
| FR-5.4 | Users shall mark an entry as completed |
| FR-5.5 | System shall prevent duplicate entries for the same user + date + slot (replace instead) |
| FR-5.6 | Users shall view current and past meal plans |
| FR-5.7 | Only the plan owner may modify a meal plan |
| FR-5.8 | The planner shall show a weekly nutrition summary (total kcal + protein) derived from the planned recipes' per-serving values |

### FR-6 — Automatic Grocery List

| ID | Requirement |
|---|---|
| FR-6.1 | System shall generate a grocery list from all recipes in a selected meal plan, scaled by servings |
| FR-6.2 | System shall aggregate same ingredients, summing quantities and converting compatible units (g↔kg, ml↔L) |
| FR-6.3 | Generated list items shall show quantity, unit, and originating recipes |
| FR-6.4 | Users shall check/uncheck items (persisted) |
| FR-6.5 | Users shall manually add or remove grocery items |
| FR-6.6 | Regenerating a list for the same week shall replace the previous generated list (confirm prompt on client) |
| FR-6.7 | Only the owner may view/edit a grocery list |

### FR-7 — Administration (deferred / optional)

| ID | Requirement |
|---|---|
| FR-7.1 | Admin role shall view and act on the reports queue |
| FR-7.2 | Admin shall be able to hide violating content (soft-delete with reason) |

> v1 ships with the `role` column and report storage; the moderation UI is optional.

### FR-8 — AI Kitchen Assistant ★

| ID | Requirement |
|---|---|
| FR-8.1 | Users shall submit a free-text description of available ingredients (≤ 500 chars) with optional max-cooking-time and vegetarian-only filters |
| FR-8.2 | System shall parse the text into structured ingredients (quantity/unit when stated) using an LLM when configured, with a deterministic keyword parser as fallback |
| FR-8.3 | System shall rank candidate recipes with a blended score: 60% ingredient match, 25% cooking time (60-min ceiling), 15% average rating (neutral 0.5 when unrated) |
| FR-8.4 | System shall require every recognised entered ingredient to appear in the recipe and return up to 8 results with match details, total time, score and `matchMode` (`complete` when 0-missing picks exist, otherwise `closest` using every entered ingredient); zero matches shall return an empty list, not an error |
| FR-8.5 | System shall optionally return a short cooking tip (≤ 45 words) generated by the LLM |
| FR-8.6 | The endpoint shall be public but rate-limited to 10 req/min/IP; identical requests shall be served from a short-lived cache (10 min) |
| FR-8.7 | When the LLM is unavailable (disabled / no key / error), the system shall degrade to the keyword parser and flag the response `aiAssisted: false` |

> Implemented alongside FR-3 (shared ingredient matcher) — see FEATURES C6. `/ai` entry points: home hero, search banner, NavBar. FR-8 assumes salt, sugar, oil, water and basic shelf-stable spices in the AI Kitchen pantry only; global search/matching is unchanged.

### FR-9 — Cloud Kitchen Marketplace ★

| ID | Requirement |
|---|---|
| FR-9.1 | Anyone shall browse cloud kitchens without logging in: name, area, open/closed state, owning cook, dish count, starting price and tagline |
| FR-9.2 | Anyone shall open an approved kitchen's menu showing available dishes only, grouped by dish category, each with price, prep time and a veg/non-veg marker; an approved closed kitchen shall be browsable but not orderable; pending or rejected kitchens shall not appear publicly |
| FR-9.3 | Signed-in customers shall place an order from one approved kitchen with one or more dishes and a structured delivery address (recipient name, 10-digit mobile, 6-digit PIN, flat/building, street/area, optional landmark, city, state) plus an optional kitchen note (≤ 300 chars); the address is snapshotted on the order and may optionally be saved to the customer's address book (max 10 saved addresses, one default); payment is cash on delivery |
| FR-9.4 | The system shall price orders server-side from live dish prices (never trusting client totals), merge duplicate dish lines, cap each dish at 20 units and an order at 20 lines, and add a flat ₹25 delivery fee |
| FR-9.5 | Each order item shall snapshot the dish name and unit price, and each order its structured delivery address, so later menu or address-book changes never alter past orders |
| FR-9.6 | Only the customer who placed an order, the owner of that kitchen, or an `ADMIN` shall view it; any other authenticated user shall receive 403 |
| FR-9.7 | Orders shall follow the lifecycle `PLACED → ACCEPTED → PREPARING → READY → OUT_FOR_DELIVERY → DELIVERED` with a timestamped status timeline; `CANCELLED` shall be reachable from `PLACED`/`ACCEPTED` by the kitchen owner or an `ADMIN` and from `PLACED` only by the customer; `DELIVERED` and `CANCELLED` shall be terminal |
| FR-9.8 | Only the kitchen owner (own kitchens) or an `ADMIN` shall advance an order through owner-allowed transitions; only the customer shall cancel their own order from `PLACED`; invalid, repeated or stale transitions shall be rejected (400/403) without overwriting a concurrent status change |
| FR-9.9 | Customers shall list their own orders newest-first with live-updating status; kitchen owners shall list incoming orders for their kitchens (newest 100); admins shall list all orders and all kitchens together with role-appropriate next actions |
| FR-9.10 | Customers shall manage a saved address book (list/create/edit/delete/set-default, max 10) and pick a saved or new address at checkout |
| FR-9.11 | Kitchen owners and admins shall update kitchen open/closed state and manage dishes (create, edit, delete, toggle availability, optional photo upload JPEG/PNG/WebP ≤ 5 MB), with access limited to the kitchen's owner or an admin |
| FR-9.12 | Admins (`ADMIN` role) shall access a global admin panel listing all kitchens and orders, from which they can moderate kitchens, open/close approved kitchens, manage any menu, filter orders by status and advance/cancel any order |
| FR-9.13 | Any signed-in user shall be able to open their own cloud kitchen with a unique auto-generated slug, name, area, optional tagline and cover image (uploaded JPEG/PNG/WebP ≤ 5 MB or URL); the kitchen starts `PENDING` and closed, is immediately manageable by its owner (menu/profile editing, resubmission after rejection), and stays off the public marketplace until an admin approves it |
| FR-9.14 | Admins shall approve or reject any kitchen with an optional review note (≤ 300 chars); approval makes it eligible for public listing/detail and owner opening (approval does not auto-open it), rejection closes it immediately; non-approved kitchens shall reject order placement (`400`) and owner open attempts (`400`); a rejected kitchen edited by its owner shall return to `PENDING` with review fields cleared; only admins may review (`403` otherwise) |
| FR-9.15 | Admins shall search/list users with role, ban state and content counts, change roles (`USER`/`ADMIN`) and ban/unban accounts with an optional reason (≤ 300 chars); changing their own role or banning themselves, and demoting or banning the final admin, shall be rejected (`400`); banned users shall be blocked from login, access-token authentication and refresh, with all refresh tokens revoked on ban; unbanning shall restore login |
| FR-9.16 | Admins shall see live marketplace summary statistics: total users, banned users, total kitchens, pending-review kitchens, open kitchens, total dishes, total orders, active (non-delivered/non-cancelled) orders and delivered-order revenue in paise/cents |
| FR-9.17 | Only the customer who placed a `DELIVERED` order shall review a dish contained in that order once per `(order, dish)` with an integer rating 1–5 and an optional comment ≤ 500 chars; non-delivered orders, unrelated dishes, non-customers and duplicates shall be rejected (`400`/`403`/`409`) |
| FR-9.18 | Public approved kitchen detail shall expose per-dish visible rating average/count and recent visible reviews (with dish name and optional owner reply); hidden reviews shall be excluded from public ratings/reviews and from reply eligibility |
| FR-9.19 | The kitchen owner (for the dish's kitchen) or an `ADMIN` shall publicly reply to or edit a reply on a visible review (reply 1–500 chars); non-owners and hidden reviews shall be rejected; admins may hide or restore any review with `status`, moderation note, moderator id and timestamp, retaining a permanent moderation record |
| FR-9.20 | After review/report changes the system shall refresh a dish's review flag: flag when ≥ 5 visible verified reviews in the last 30 days average below 2.5 stars, or when ≥ 3 pending `DISH_REVIEW` reports target its visible reviews in that 30-day window; flagged dishes expose reason/timestamp, clear when conditions no longer hold, and keep original `flaggedAt` while still flagged |
| FR-9.21 | Reports shall support a `DISH_REVIEW` target with the same one-report-per-user rule; admins shall list/search reports and triage them `PENDING → REVIEWED → RESOLVED/DISMISSED`, with dish flags refreshed after triage |

> Implemented in Phase 9 (leader feedback) + marketplace upgrade + admin moderation — see FEATURES Group M. Endpoints: `GET /kitchens`, `GET /kitchens/mine`, `GET /kitchens/:slug`, `POST /kitchens`, `POST /kitchens/image`, `PATCH /kitchens/:id`, `POST/PATCH/DELETE /kitchens/:kitchenId/dishes(/:dishId)`, `POST /kitchens/:kitchenId/dishes/image`, `GET/POST /addresses`, `PATCH/DELETE /addresses/:id`, `POST /orders`, `GET /orders`, `GET /orders/:id`, `PATCH /orders/:id/status`, `GET /kitchen/orders`, `POST /orders/:orderId/reviews`, `PATCH /reviews/:reviewId/reply`, `GET/POST /reports`, `GET /admin/kitchens`, `PATCH /admin/kitchens/:id/review`, `GET /admin/users`, `PATCH /admin/users/:id/role`, `PATCH /admin/users/:id/ban`, `GET /admin/stats`, `GET /admin/orders`, `GET /admin/dish-reviews`, `PATCH /admin/dish-reviews/:id`, `GET /admin/reports`, `PATCH /admin/reports/:id`. Seeded admin: `demo_admin` / `Demo1234!`; seeded kitchens are approved and editable in-app, and any signed-in user can open a new kitchen pending approval. Online payments and live rider GPS are post-v1.

---

## 5. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-1 | Security | Passwords hashed with scrypt (via `@nestjs/authentication` `PasswordHasher`, logN ≥ 2¹⁴ default); JWT signed with HS256 from env secret; refresh tokens stored hashed, revocable |
| NFR-2 | Security | All mutating endpoints require authentication + ownership/role checks; inputs validated by class-validator (whitelist, forbid non-whitelisted) |
| NFR-3 | Security | API rate-limited: 100 req/min/IP global, 10 req/min on auth endpoints, 30 req/min on refresh (cookie-gated, hit by every page load); CORS restricted to frontend origin |
| NFR-4 | Performance | API p95 latency < 300 ms for CRUD; search < 500 ms at 10k recipes; list endpoints paginated (no unbounded responses) |
| NFR-5 | Reliability | Database access through Prisma transactions for multi-write operations (e.g. grocery generation) |
| NFR-6 | Usability | Responsive layout from 360px → desktop; core flows (register, upload recipe, search, plan week) completable in ≤ 5 clicks after login |
| NFR-7 | Compatibility | Works on latest Chrome, Firefox, Edge, Safari; key flows verified at 375px and 1440px widths |
| NFR-8 | Maintainability | Modular NestJS (one module per domain), React components co-located by feature; TypeScript strict mode; ESLint + Prettier enforced |
| NFR-9 | Testability | Backend: unit tests for services (match scoring, grocery aggregation, rating math) + Supertest e2e for auth and recipes; ≥ 60% line coverage on `src/` services |
| NFR-10 | Availability | Demo deployment reachable over HTTPS; graceful error responses (structured `{ statusCode, message, error }`) on all failures |
| NFR-11 | Data integrity | Referential integrity via Prisma relations + DB constraints; soft delete for user-generated content; audit timestamps (`createdAt`, `updatedAt`) on all tables |
| NFR-12 | Portability | Entire local stack runs with `docker compose up -d` + `pnpm install` + two dev commands; no machine-specific configuration |

---

## 6. External Interfaces

### 6.1 User Interface (summary)
- **Web SPA:** top nav (Discover, Search, AI Kitchen, Kitchens, Planner, Community, notifications, profile menu incl. My orders / Kitchen dashboard / Saved addresses / Admin panel for `ADMIN`), home feed, recipe detail, "What's in My Kitchen?" wizard, AI Kitchen Assistant, cloud kitchen browse/category menu/cart/checkout with saved addresses, order tracking + timeline, owner dashboard with self-service kitchen onboarding, approval status/resubmission and menu management, global admin panel with kitchen moderation, user role/ban management and summary stats, planner grid, grocery checklist.
- Visual design (palette, typography, components, layouts) is governed by the binding contract **[DESIGN.md](DESIGN.md)**.
- Full UI notes live in [FEATURES.md](FEATURES.md) per feature.

### 6.2 Software Interfaces

| Interface | Protocol | Notes |
|---|---|---|
| React ↔ NestJS | HTTPS, JSON, REST | Base path `/api/v1`; error envelope `{ statusCode, message, error }` |
| NestJS ↔ PostgreSQL | TCP 5432 (Prisma) | Connection via `DATABASE_URL` |
| NestJS ↔ Cloudinary | HTTPS | Signed upload params generated server-side |
| Auth | HTTP-only cookies (refresh) + `Authorization: Bearer` (access) | See FR-1.2–1.3 |

### 6.3 Communication Interfaces
- JSON over HTTP/1.1; UTF-8; ISO 8601 timestamps in UTC.

---

## 7. Data Requirements (summary)

- Full ERD, table definitions, constraints, and indexes: **[SCHEMA.md](SCHEMA.md)**.
- Core entities: `User`, `Recipe`, `Ingredient`, `RecipeIngredient`, `Instruction`, `Comment`, `Rating`, `Like`, `Favorite`, `Follow`, `CookedAttempt`, `MealPlan`, `MealEntry`, `GroceryList`, `GroceryItem`, `Report`, `RefreshToken`, `Kitchen`, `Dish`, `Order`, `OrderItem`, `Address`, `OrderStatusEvent`.
- Data retention: soft-deleted rows retained (recoverable, examinable); no hard deletes of user content in v1.

---

## 8. Out-of-Scope (v1)

| Item | Reason | Target |
|---|---|---|
| Google/social login | Extra OAuth setup cost | Optional Phase 8 |
| Socket.IO real-time notifications | Complexity; polling/refresh sufficient for demo | Optional Phase 8 |
| AI recipe generator (LLM) | External API dependency | Optional Phase 8 |
| Image-based ingredient recognition | ML pipeline cost | Optional Phase 8 |
| Nutrition calculator | Data source needed | Optional Phase 8 |
| Smart cooking mode (timers) | UX polish | Optional Phase 8 |
| Hindi/multilingual UI | Translation effort | Optional Phase 8 |
| Password reset via email | SMTP setup | Post-v1 |
| Native mobile app | Timeline | Out of project |
| Online payments / wallets | Cash on delivery only in the marketplace push | Post-v1 |
| Live rider GPS tracking | Status lifecycle + timeline covers delivery progress | Post-v1 |

---

## 9. Acceptance Overview (project-level)

The project is accepted for evaluation when a reviewer can, on a fresh deployment:

1. Register, log out, log in as two different users.
2. Create a recipe with image, ingredients, and steps; see it in the public list.
3. Use "What's in My Kitchen?" with 3–4 ingredients and receive correctly ranked results with missing-ingredient lists.
4. Like, comment, and rate the recipe from the second account; observe counts/average update.
5. Create a weekly meal plan and generate a grocery list with merged quantities.
6. Confirm private recipes are invisible to the other user.
7. Open the AI Kitchen Assistant, describe the pantry in one sentence, receive ranked picks (or the smart-match fallback) and add one to the planner.
8. Browse the cloud kitchens, open a category-grouped menu, save a structured delivery address, place a cash-on-delivery order, and watch the kitchen owner advance it from PLACED to DELIVERED with a timestamped timeline while the customer's tracking page updates.
9. Log in as `demo_admin` (`Demo1234!`), open `/admin`, manage any kitchen's open/closed state and menu (add/edit/delete dishes + upload an image), filter all orders by status and advance or cancel any order.
10. As a regular signed-in user, open `/kitchen`, click **Open a kitchen**, fill in the profile and upload a cover; the kitchen starts `PENDING` and hidden, add a dish, have an admin approve it from `/admin`, then open it and confirm it appears on `/kitchens`. Verify an admin can search users, change roles, ban/unban and view stats.

---

*Related documents: [FEATURES.md](FEATURES.md) · [SCHEMA.md](SCHEMA.md) · [TECH_STACK.md](TECH_STACK.md) · [DESIGN.md](DESIGN.md) · [ROADMAP.md](ROADMAP.md)*
