# RecipeHub

> **Discover. Cook. Share. Repeat.**

An AI-powered recipe sharing and food management platform — built to answer one simple question:

> *"I have 2 potatoes, 1 onion, tomatoes, and some rice. What can I cook?"*

RecipeHub combines a **food community** (Instagram/Pinterest for cooks) with a **smart kitchen assistant** (ingredient-based recipe matching, weekly meal planning, and automatic grocery lists) and a **cloud kitchen marketplace** (order hot food from home-run kitchens, cash on delivery, tracked live).

---

## The Problem

Millions of home cooks open the fridge, see a handful of ingredients, and have no idea what to cook. Existing recipe sites assume you already know *what* you want to make. RecipeHub flips the starting point: **you tell it what you have — it tells you what you can cook.**

## The Solution

| Capability | What it does |
|---|---|
| **What's in My Kitchen?** | Enter your available ingredients → get recipes ranked by match %, with missing ingredients clearly listed |
| **Recipe Sharing** | Home cooks upload recipes with photos, step-by-step instructions, and ingredient quantities |
| **Food Community** | Like, comment, rate 1–5 stars, follow cooks, save favorites, and post *"I Tried This Recipe"* photos |
| **Weekly Meal Planner** | Plan breakfast/lunch/dinner for every day of the week |
| **Auto Grocery List** | All planned recipes aggregated into one shopping list with merged quantities |
| **Cloud Kitchen Marketplace** | Browse cloud kitchens with category-grouped menus, save delivery addresses, place a cash-on-delivery order, and track its status timeline live — any signed-in user can open their own kitchen for admin approval; owners manage their kitchen/menu, reply to verified dish reviews, and admins moderate kitchens, manage users, and triage reports/review flags |

## Feature Overview

| # | Feature group | Highlights | Phase |
|---|---|---|---|
| A | Auth & Profiles | Register/login (JWT), profile, follow/unfollow | 2 |
| B | Recipe Management | CRUD, photos, ingredients, steps, cuisine/category, public/private | 3 |
| C | Smart Ingredient Search | Match %, missing ingredients, filters (time, veg, cuisine) | 4 |
| C6 | AI Kitchen Assistant | One-line pantry input → Gemini picks ranked by match/time/rating + chef tip, add to planner | 7 |
| D | Social Community | Likes, comments, ratings, favorites, "I Tried This", reports, testimonials feed | 5 |
| E | Weekly Meal Planner | Day × slot grid, servings, history, weekly nutrition summary | 6 |
| F | Automatic Grocery List | Ingredient aggregation, unit merging, grouped check-off, export (.txt/.csv/print) | 6 |
| M | Cloud Kitchen Marketplace | Browse kitchens, category menus, saved structured addresses, COD checkout with optional Razorpay/UPI online payment, live order tracking + timeline, order status and new-order notifications/emails, verified dish reviews + owner replies, self-service kitchen onboarding with admin approval, owner kitchen/dish management, admin panel with user management + stats + reviews/reports moderation queue (leader feedback); email verification + password reset | 9 |
| — | Curated Indian Collection | 75 authentic Indian dishes (25 breakfast / 25 lunch / 25 dinner) with licensed Wikimedia Commons photos, nutrition, and seeded ratings, likes, comments & cooked attempts | 7 |
| — | Advanced (optional) | AI recipe generator, image recognition, nutrition, smart cooking mode, Hindi | 8 |

Full details: **[docs/FEATURES.md](docs/FEATURES.md)**

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19 + Vite + TypeScript + Tailwind CSS + TanStack Query + Zustand |
| Design system | "Harvest & Sage" — Playfair Display + DM Sans, forest/cream/terracotta ([docs/DESIGN.md](docs/DESIGN.md)) |
| Backend | NestJS + TypeScript + REST + JWT + `@nestjs/ai` (Gemini → AI Kitchen Assistant) |
| Database | PostgreSQL + Prisma ORM |
| Images | Cloudinary when configured, with local `/uploads/…` fallback for development |
| Local infra | Docker Compose (PostgreSQL) |

Full rationale: **[docs/TECH_STACK.md](docs/TECH_STACK.md)**

## Demo Accounts

Seeded by `pnpm seed` (password for all demo accounts: `Demo1234!`):

| Username | Role / purpose |
|---|---|
| `demo_chef` | Owner of Spice Route Kitchen (`/kitchen`) |
| `demo_baker` | Owner of Mira's Bake House (`/kitchen`) |
| `demo_grill` | Demo cook (recipes / planner / social) |
| `demo_admin` | `ADMIN` — global marketplace admin panel (`/admin`) |

`rajgupta` is a pre-existing account preserved by the seed. Any other signed-in user can open their own cloud kitchen from `/kitchen`; it starts pending review and closed until an admin approves it and the owner opens it.

## Documentation Index

| Document | Contents |
|---|---|
| [docs/SRS.md](docs/SRS.md) | Software Requirements Specification — actors, use cases, functional & non-functional requirements |
| [docs/FEATURES.md](docs/FEATURES.md) | Every feature with user stories, API endpoints, and acceptance criteria |
| [docs/SCHEMA.md](docs/SCHEMA.md) | Full database schema — ERD, tables, columns, constraints, indexes |
| [docs/TECH_STACK.md](docs/TECH_STACK.md) | Technology choices with rationale and rejected alternatives |
| [docs/DESIGN.md](docs/DESIGN.md) | **Binding UI/UX design system** — palette, typography, page specs, component library, Tailwind tokens |
| [docs/IMAGE_CREDITS.md](docs/IMAGE_CREDITS.md) | Attribution, license, and source links for the 75 curated Indian recipe cover photos |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Production deployment guide — Vercel, Render, environment variables, cookies, migrations, email, payments, monitoring, backups |
| [docs/PILOT.md](docs/PILOT.md) | Pilot launch gate, smoke test, weekly metrics, SQL queries, and incident runbook |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Phase-by-phase development plan, dependencies, definition of done |

## Project Structure

```
Final year project/
├── README.md
├── docs/
│   ├── SRS.md
│   ├── FEATURES.md
│   ├── SCHEMA.md
│   ├── TECH_STACK.md
│   ├── DESIGN.md
│   ├── IMAGE_CREDITS.md
│   └── ROADMAP.md
├── apps/
│   ├── api/                  # NestJS backend
│   └── web/                  # React frontend
├── docker-compose.yml        # PostgreSQL
└── package.json              # pnpm workspace root
```

## Development Roadmap (summary)

| Phase | Work | Status |
|---|---|---|
| 0 | Documentation | ✅ Done |
| 1 | Monorepo scaffold + Prisma + Docker | ✅ Done (commit `ab1f372`) |
| 2 | Authentication & profiles | ✅ Done (DoD 16/16) |
| 3 | Recipe CRUD & image upload | ✅ Done (DoD 36/36) |
| 4 | Ingredient-based search & matching | ✅ Done (DoD 36/36) |
| 5 | Social features (like, comment, rating, follow) | ✅ Done (DoD 31/31) |
| 6 | Meal planner & grocery list | ✅ Done (DoD 39/39) |
| 7 | Polish, seed data, testing, deploy | 🔄 In progress (seed ✅ — 103 recipes incl. 75 curated Indian dishes, tests ✅, AI Kitchen ✅, deploy ⬜) |
| 8 | Advanced / AI features (optional) | ⬜ Not started |
| 9 | Cloud Kitchen Marketplace (leader feedback) | ✅ Done (schema + seed, API incl. addresses + admin moderation/users/stats/reviews/reports, web flow + self-service kitchen onboarding with approval + owner menu management + admin panel + reviews/replies/moderation, docs; gate green 159 unit (136 API + 23 web) + 144 e2e) |

Full plan: **[docs/ROADMAP.md](docs/ROADMAP.md)**

---

*B.Tech CSE Final Year Project — Solo developer, 8–12 week timeline.*
