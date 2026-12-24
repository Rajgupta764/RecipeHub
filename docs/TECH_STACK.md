# Technology Stack

**Project:** RecipeHub  
**Companion docs:** [SRS.md](SRS.md) · [FEATURES.md](FEATURES.md) · [SCHEMA.md](SCHEMA.md) · [DESIGN.md](DESIGN.md) · [ROADMAP.md](ROADMAP.md)

---

## 1. Stack Overview

| Layer | Technology | Version target |
|---|---|---|
| Language (all layers) | **TypeScript** | 5.x |
| Frontend framework | **React** | 19.x |
| Build tool | **Vite** | 8.x |
| Styling | **Tailwind CSS** | 3.x |
| Server-state data | **TanStack Query** | 5.x |
| Client UI state | **Zustand** | 5.x |
| Routing | **React Router** | 7.x |
| Forms | **React Hook Form + Zod** | latest |
| Backend framework | **NestJS** | 12.x |
| API style | **REST** under `/api/v1` | — |
| Validation (server) | **class-validator / class-transformer** | latest |
| Auth | **JWT** (access) + httpOnly cookie (refresh), **scrypt** via `@nestjs/authentication` | — |
| ORM | **Prisma** | 7.x |
| Database | **PostgreSQL** | 16 |
| Image storage | **Cloudinary** | free tier |
| API docs | **Swagger** (`@nestjs/swagger`) | — |
| Rate limiting | **@nestjs/throttler** | — |
| AI assistant (C6) | **@nestjs/ai** + **Vercel AI SDK** (`ai`, `@ai-sdk/google`) → Google Gemini free tier | 1.x / 7.x |
| Testing | **Vitest** (+ Supertest for e2e) | — |
| Lint / format | **oxlint + Prettier** | — |
| Monorepo | **pnpm workspaces** | — |
| Local infra | **Docker Compose** (Postgres only) | — |
| Deployment (target) | **Render** (API) + **Vercel** (web) | free tiers |

**Optional / Phase 8 only:** Google Vision (image recognition), Socket.IO (real-time), Google OAuth. Google Gemini is already in use for the AI Kitchen Assistant (C6, free tier, graceful fallback when no key).

---

## 2. Frontend Decisions

### 2.1 React 19 + Vite
- **Why:** industry standard, huge hiring/ecosystem value for a final-year project, fast HMR with Vite.
- **Rejected — CRA:** deprecated/unmaintained.
- **Rejected — Next.js:** SSR adds deploy complexity; this app is an authenticated SPA — SSR buys little.
- **Rejected — Redux Toolkit as primary store:** heavier boilerplate for CRUD server data; TanStack Query handles caching, refetching, pagination, mutations out of the box. Zustand kept only for auth/session UI state (token presence, current user).

### 2.2 Tailwind CSS
- **Why:** rapid consistent UI without writing CSS files; utility classes map cleanly to designs; easy responsive (`sm:/md:/lg:`).
- **Rejected — Material UI:** opinionated look; harder to make a distinctive food-community brand.
- **Rejected — plain CSS / CSS Modules:** slower for solo dev.
- **Design tokens:** the "Harvest & Sage" palette (`forest`, `cream`, `terracotta`, `sage`, `sand`, `ink`, `muted`, `card`, `line`), `font-heading` (Playfair Display) / `font-sans` (DM Sans), radii (`card` 14px, `panel` 18px), and shadow `soft` are defined once in `tailwind.config.js` per **[DESIGN.md §9](DESIGN.md)** — components must use token classes only, never arbitrary hex colors.

### 2.3 TanStack Query + Zustand split
| State | Tool | Examples |
|---|---|---|
| Server data | TanStack Query | recipes, search results, profile, meal plan |
| Session/UI | Zustand | access token in memory, `isAuthed`, sidebar open |

- Access token kept in memory (not localStorage) to limit XSS theft; refresh flow re-obtains it on 401 (interceptor in axios/fetch wrapper).

### 2.4 React Hook Form + Zod
- Forms: register, recipe create, planner — performance and clean validation.
- Zod schemas shared conceptually with backend rules (server remains authoritative via class-validator).

### 2.5 Structure (feature folders)

> **All UI must follow the binding design contract: [docs/DESIGN.md](DESIGN.md)** — palette, typography, page specs, component library, and design QA checklist.

```
apps/web/src/
├── app/                # router, providers, layout
├── features/
│   ├── auth/           # login, register
│   ├── ai/             # AI Kitchen Assistant page (C6)
│   ├── home/           # landing feed
│   ├── community/      # following/discover feed (D5)
│   ├── kitchens/       # /kitchens browse + /kitchens/:slug category menu, cart, CheckoutModal (M1–M3, M7)
│   ├── addresses/      # /addresses saved address book + shared AddressFields (M7)
│   ├── orders/         # /orders list + /orders/:id tracking/timeline, StatusPill, OrderAddress (M4–M5)
│   ├── kitchen/        # /kitchen owner dashboard (approval status, edit/resubmit) + OpenKitchenModal + DishManager/DishFormModal (M6, M8, M10)
│   ├── admin/          # /admin global admin panel: stats, kitchen moderation, user roles/bans, menu manager, orders (M9)
│   ├── profile/        # profile page tabs
│   ├── recipes/        # list/detail/form/reviews/attempts
│   ├── search/         # What's in My Kitchen
│   └── planner/        # weekly grid + grocery sidebar (P6)
├── components/         # shared UI (Button, Modal, RecipeCard…)
├── lib/                # api client, query client, typed fetchers (recipes, social, planner, ai, marketplace)
└── assets/
```

---

## 3. Backend Decisions

### 3.1 NestJS
- **Why:** modular architecture (one module per domain: `auth`, `recipes`, `search`, `social`, `planner`, `grocery`, `ai`, `kitchens`, `orders`), dependency injection, guards/interceptors/pipes as first-class — demonstrates real backend engineering (SRS constraint C1).
- **Rejected — Express raw:** no structure, validation/DTOs manual, weaker demo for examiner.
- **Rejected — Fastify:** NestJS default express adapter is sufficient; swapping adds friction.
- **Rejected — tRPC:** couples frontend/backend contracts tightly; REST + Swagger is clearer for a viva.

### 3.2 REST API conventions
- Base: `/api/v1`
- Resource naming: plural nouns (`/recipes`, `/meal-plans`, `/grocery-items`)
- Auth: `Authorization: Bearer <accessToken>`; refresh via httpOnly cookie
- Errors: global exception filter → `{ statusCode, message, error }`
- Pagination: `?page=&limit=` → `{ items, meta }`
- DTOs validated with `class-validator` (`whitelist: true`, `forbidNonWhitelisted: true`)
- OpenAPI via Swagger at `/api/docs` (dev)

### 3.3 Auth design

```
Register/Login
  → verify scrypt hash (PasswordHasher from @nestjs/authentication)
  → access JWT  (15 min default, HS256, payload: sub, username, role)
  → refresh token (random, stored SHA-256 hashed, 7 days,
     httpOnly + SameSite=Strict cookie, path /api/v1/auth,
     rotated every refresh, family reuse-detection revokes session,
     30s reuse-grace — REFRESH_REUSE_GRACE_MS, 0 in tests — so two
     concurrent same-token refreshes don't self-revoke)

Guards: global bearer guard (@Public() to opt out)
        + @Authenticate({ optional: true }) for public-with-viewer routes

Client hardening (apps/web): single-flight refresh (module-level promise),
        Web Locks for cross-tab coordination, keepalive fetch so an in-flight
        refresh survives page unload, bootstrap retry loop (~31s) + explicit
        "session expired" event on definitive 401/403
```

- **Rejected — sessions in DB only:** JWT demonstrates industry pattern; refresh table still gives revocation.
- **Rejected — single long-lived JWT:** cannot revoke, security smell.
- **Google OAuth:** deferred (P8) via `@nestjs/passport` + `@nestjs/axios` if time permits.

### 3.4 Prisma
- **Why:** type-safe queries end-to-end, migrations (`prisma migrate`), seeding built-in, fastest path for solo dev.
- **Rejected — TypeORM:** weaker DX, more footguns.
- **Rejected — raw SQL:** loses type safety; only raw SQL allowed for FTS/trigram special queries via `$queryRaw`.

### 3.5 Module layout

```
apps/api/src/
├── main.ts                 # bootstrap, helmet, cors, swagger, throttler
├── app.module.ts
├── app.controller.ts / app.service.ts
├── common/                 # filters, pipes, guards, decorators, week helpers
├── auth/
├── users/
├── recipes/                # recipe CRUD + catalog-facing endpoints
├── search/                 # ingredient + text search
├── ai/                     # AI Kitchen Assistant (C6): parse → rank → tip, fallback parser
├── kitchens/               # cloud kitchens: list, detail/menu, mine, create (M10), update, dish CRUD + image upload (M1–M2, M8)
├── addresses/              # saved addresses CRUD + shared DTO/formatting (M7)
├── admin/                  # AdminGuard + all kitchens/orders for ADMIN (M9)
├── orders/                 # orders: order-state machine (customer/owner/admin), COD place/views/transitions + history (M3–M6)
├── social/                 # likes, comments, ratings, favorites, follows, attempts, reports, feed, notifications, testimonials
├── meal-plans/             # weekly plan + entries (P6)
├── grocery/                # list generation, unit merge, check-off (P6)
├── health/
├── prisma/                 # PrismaService (seed lives in prisma/seed.mjs)
└── generated/prisma/       # generated Prisma client (never edit by hand)
```

---

## 4. Database & Data Layer

| Choice | Detail |
|---|---|
| DB | PostgreSQL 16 — relational integrity, FTS (`tsvector`), trigram (`pg_trgm`), CHECK constraints, arrays (`interests text[]`) |
| ORM | Prisma — schema-first, migrations, generated client |
| IDs | UUID v4 — safe in URLs |
| Deletes | Soft delete (`deletedAt`) for recipes/comments |
| Counters | Denormalized `likeCount`, `ratingCount` etc. updated transactionally |
| Extensions | `pg_trgm` for fuzzy search |

**Rejected — MongoDB:** document model fights the many-to-many joins (likes, follows, recipe_ingredients); weaker exam story for relational design.  
**Rejected — MySQL:** fine alternative, but Postgres FTS + trigram are needed for C4 search.  
**Rejected — Elasticsearch/Meilisearch:** overkill for ≤ 10k recipes (NFR-4).

Full design: **[SCHEMA.md](SCHEMA.md)**.

---

## 5. Image Handling

- **Now (dev): local disk** — multer stores covers/avatars/attempt photos under `apps/api/uploads/…`, served statically at `/uploads/…` (same URLs a CDN would serve; controllers mkdir the folders on demand).
- **Deploy (P7): Cloudinary** (unsigned-from-browser avoided): backend returns **signed upload params** → browser uploads directly to Cloudinary → URL saved via API; swap behind the same interface.
- Transformations on-thefly once Cloudinary lands: `w_400,h_300,c_fill` for cards; full-res for detail.
- Limits: jpeg/png/webp, ≤ 5 MB (SRS FR-2.9).
- **Rejected — AWS S3:** more setup (IAM, buckets) than needed; Cloudinary free tier enough (Assumption A2).

---

## 6. Testing Strategy

| Layer | Tool | Scope |
|---|---|---|
| Unit | Vitest | match% calculator, unit-merge logic, week math, Bayesian rating, slug generator, review flagging/moderation rules, report target validation/flag refresh |
| Integration (e2e) | Vitest + Supertest | auth flows, recipe CRUD ownership, search, social, planner, AI kitchen, marketplace/orders/reviews/moderation (`test/*.e2e-spec.ts`, serial) |
| Frontend | Vitest + Testing Library | `quantity.spec.ts` — 16 tests for `formatQuantity`, unit pluralisation, fraction/mixed-number formatting and ingredient line rendering; `address.spec.ts` — 7 tests for address validation/formatting, saved-address mapping and digit masking |
| Manual | DoD smoke scripts (`apps/api/dod*-test.mjs`) + demo script in FEATURES.md | viva walkthrough |

Target: **≥ 60% line coverage** on `apps/api/src/**/services` (NFR-9).

Current (Dec 2026, after dish reviews/moderation): **159 unit (136 API + 23 web) + 144 e2e** passing (`pnpm --filter api test` → 17 files / `pnpm --filter web test` → 2 files / `pnpm --filter api run test:e2e` → 9 files serial); lint + typecheck green (one pre-existing lint warning in `RecipeForm.tsx`). Coverage % not yet measured against the 60% target.

---

## 7. Tooling & Quality

| Tool | Purpose |
|---|---|
| pnpm | package manager + workspaces (faster than npm) |
| oxlint | lint (fast Rust linter; superset of the eslint rules we use) |
| Prettier | format (single quotes, 100 width) |
| tsconfig strict | `strict: true` everywhere |
| Husky + lint-staged (optional) | pre-commit lint |
| dotenv / @nestjs/config | env config (`DATABASE_URL`, `JWT_SECRET`) |

---

## 8. Project Monorepo Structure

```
Final year project/
├── README.md
├── docs/
│   ├── SRS.md
│   ├── FEATURES.md
│   ├── SCHEMA.md
│   ├── TECH_STACK.md
│   ├── DESIGN.md
│   └── ROADMAP.md
├── apps/
│   ├── api/                      # NestJS
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   ├── migrations/
│   │   │   └── seed.mjs
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── app.module.ts
│   │   │   ├── common/
│   │   │   ├── auth/  users/  recipes/  search/
│   │   │   ├── ai/  kitchens/  orders/  addresses/  admin/
│   │   │   ├── social/  meal-plans/  grocery/
│   │   │   ├── health/  prisma/
│   │   │   └── generated/prisma/  # prisma generate output
│   │   ├── test/                  # e2e specs (vitest e2e config)
│   │   ├── dod*-test.mjs          # live DoD smoke scripts
│   │   ├── .oxlintrc.json
│   │   ├── package.json
│   │   └── tsconfig.json
│   └── web/                      # React + Vite
│       ├── src/
│       │   ├── app/
│       │   ├── features/          # ai, auth, community, home, kitchens, orders, kitchen, addresses, admin, planner, profile, recipes, search
│       │   ├── components/
│       │   ├── lib/
│       │   └── assets/
│       ├── package.json
│       └── vite.config.ts
├── package.json                  # pnpm workspace root
├── pnpm-workspace.yaml
├── docker-compose.yml            # postgres:16 (host port 5544)
├── .env.example
├── .gitignore
└── .prettierrc
```

---

## 9. Environment Variables

```bash
# apps/api/.env
# NOTE: host port 5544 — this dev machine runs Windows PostgreSQL services on 5432/5434
DATABASE_URL="postgresql://recipehub:recipehub@localhost:5544/recipehub?schema=public"
JWT_ACCESS_SECRET="change-me-access"
JWT_ACCESS_TTL="15m"
JWT_REFRESH_SECRET="change-me-refresh"
CLOUDINARY_CLOUD_NAME=""
CLOUDINARY_API_KEY=""
CLOUDINARY_API_SECRET=""
CORS_ORIGIN="http://localhost:5173"
PORT=3000

# apps/web/.env
VITE_API_URL="http://localhost:3000/api/v1"
```

---

## 10. Deployment (Phase 7)

| Piece | Target | Notes |
|---|---|---|
| Postgres | Render/Railway managed DB, or Docker on host | free tiers OK for demo |
| API | Render (web service) | build: `pnpm --filter api build && prisma migrate deploy` |
| Web | Vercel | static SPA, env `VITE_API_URL` |
| Images | Cloudinary | already external |
| Local | `docker compose up -d` + `pnpm dev` | NFR-12 |

---

## 11. Decision Log (quick reference)

| Decision | Choice | Rejected | Top reason |
|---|---|---|---|
| Language | TypeScript everywhere | JS | safety, exam polish |
| Frontend | React + Vite SPA | Next.js | no SSR need |
| Server state | TanStack Query | Redux Toolkit | less boilerplate |
| UI state | Zustand | Redux | minimal |
| Styling | Tailwind | MUI, CSS modules | speed |
| Backend | NestJS | Express, Fastify | structure, DI, guards |
| API | REST + Swagger | GraphQL, tRPC | clarity for viva |
| DB | PostgreSQL | MongoDB, MySQL | FTS + relational design |
| ORM | Prisma | TypeORM, raw SQL | type safety, migrations |
| Auth | JWT + rotating refresh cookie | session-only, single JWT | revocation + modern pattern |
| Images | Cloudinary | S3, local disk | free, CDN, simple |
| Search | pg_trgm + tsvector | Elasticsearch | scale-appropriate |
| Realtime | polling/refetch | Socket.IO | defer complexity |
| Marketplace | COD only, flat ₹25 fee, server-priced orders, snapshotted line items + structured address, guarded state machine + status timeline, owner/admin dish CRUD with local image upload, saved address book, self-service kitchen onboarding, admin panel | full payments, cart service, online delivery tracking | 2-week leader-feedback push + Zomato-like upgrade; keeps viva demo self-contained |
| Monorepo | pnpm workspaces | turborepo, separate repos | simple, shared types |

---

*Related: [SCHEMA.md](SCHEMA.md) · [ROADMAP.md](ROADMAP.md)*
