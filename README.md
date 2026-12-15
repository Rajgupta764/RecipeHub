# RecipeHub

> **Discover. Cook. Share. Repeat.**

An AI-powered recipe sharing and food management platform — built to answer one simple question:

> *"I have 2 potatoes, 1 onion, tomatoes, and some rice. What can I cook?"*

RecipeHub combines a **food community** (Instagram/Pinterest for cooks) with a **smart kitchen assistant** (ingredient-based recipe matching, weekly meal planning, and automatic grocery lists).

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

## Feature Overview

| # | Feature group | Highlights | Phase |
|---|---|---|---|
| A | Auth & Profiles | Register/login (JWT), profile, follow/unfollow | 2 |
| B | Recipe Management | CRUD, photos, ingredients, steps, cuisine/category, public/private | 3 |
| C | Smart Ingredient Search | Match %, missing ingredients, filters (time, veg, cuisine) | 4 |
| D | Social Community | Likes, comments, ratings, favorites, "I Tried This", reports | 5 |
| E | Weekly Meal Planner | Day × slot grid, servings, history | 6 |
| F | Automatic Grocery List | Ingredient aggregation, unit merging, check-off | 6 |
| — | Advanced (optional) | AI recipe generator, image recognition, nutrition, smart cooking mode, Hindi | 8 |

Full details: **[docs/FEATURES.md](docs/FEATURES.md)**

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19 + Vite + TypeScript + Tailwind CSS + TanStack Query + Zustand |
| Design system | "Harvest & Sage" — Playfair Display + DM Sans, forest/cream/terracotta ([docs/DESIGN.md](docs/DESIGN.md)) |
| Backend | NestJS + TypeScript + REST + JWT |
| Database | PostgreSQL + Prisma ORM |
| Images | Local disk `/uploads/…` (Cloudinary planned for deploy phase) |
| Local infra | Docker Compose (PostgreSQL) |

Full rationale: **[docs/TECH_STACK.md](docs/TECH_STACK.md)**

## Documentation Index

| Document | Contents |
|---|---|
| [docs/SRS.md](docs/SRS.md) | Software Requirements Specification — actors, use cases, functional & non-functional requirements |
| [docs/FEATURES.md](docs/FEATURES.md) | Every feature with user stories, API endpoints, and acceptance criteria |
| [docs/SCHEMA.md](docs/SCHEMA.md) | Full database schema — ERD, tables, columns, constraints, indexes |
| [docs/TECH_STACK.md](docs/TECH_STACK.md) | Technology choices with rationale and rejected alternatives |
| [docs/DESIGN.md](docs/DESIGN.md) | **Binding UI/UX design system** — palette, typography, page specs, component library, Tailwind tokens |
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
| 6 | Meal planner & grocery list | ✅ Done (DoD 37/37) |
| 7 | Polish, seed data, testing, deploy | ⬜ Not started |
| 8 | Advanced / AI features (optional) | ⬜ Not started |

Full plan: **[docs/ROADMAP.md](docs/ROADMAP.md)**

---

*B.Tech CSE Final Year Project — Solo developer, 8–12 week timeline.*
