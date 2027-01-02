# UI/UX Design System — RecipeHub

**Project:** RecipeHub — *Discover. Cook. Share. Repeat.*  
**Status:** Binding design contract — every screen, component, and PR must follow this document.  
**Companion docs:** [README.md](../README.md) · [FEATURES.md](FEATURES.md) · [TECH_STACK.md](TECH_STACK.md) · [ROADMAP.md](ROADMAP.md)

> **Reference benchmark:** premium editorial food magazine × Pinterest discovery × modern SaaS (style reference: the "Savora" hero layout — editorial serif headline with italic accent, cream canvas, dark organic image panel, floating ingredient chips, bold stat row). If available, keep the screenshot at `docs/assets/hero-reference.png`.

---

## 1. Design Direction

RecipeHub must feel like a **professionally designed startup SaaS product combined with a premium food magazine** — never a generic admin dashboard, never a template food blog.

**Personality:**

| Trait | Meaning in practice |
|---|---|
| **Premium & elegant** | Editorial typography, refined palette, intentional whitespace |
| **Warm & welcoming** | Cream backgrounds, earthy tones, friendly copy |
| **Modern & minimal** | Flat surfaces, subtle borders, few shadows, no clutter |
| **Imagery-first** | Large realistic food photography carries the emotional weight |
| **Easy to navigate** | Clear hierarchy, ≤ 3 clicks to any core feature |
| **Unique** | Distinctive hero layouts, chip-based UI, stat rows — not Bootstrap-y cards in a grid |

**Non-goals (banned):** generic dashboards with sidebar stat tiles, neon/dark-mode-first UI, excessive gradients, glassmorphism, heavy drop shadows, stock-icon salad, lorem-ipsum-looking density.

---

## 2. Colour Palette — "Harvest & Sage"

Use these tokens **exactly**. They map 1:1 to Tailwind theme keys (see §9).

| Token | Hex | Role | Usage rules |
|---|---|---|---|
| `forest` | `#183D32` | **Primary** | Primary buttons, active nav pills, links, key headings on light, logo, footer bg |
| `cream` | `#F8F5ED` | **Page background** | Every page's base canvas; never use pure `#fff` for full pages |
| `terracotta` | `#D97745` | **Accent** | Highlight CTAs, match-% badges, "Chef's picks" eyebrows, stars hover, active chips, badges |
| `sage` | `#E9EDE3` | **Secondary surface** | Section bands, input fills, inactive chip bg, subtle panels |
| `sand` | `#D8C9AE` | **Warm neutral** | Decorative rules, dividers on dark, secondary borders, placeholder art |
| `ink` | `#24352D` | **Primary text** | Body copy, titles (when not forest) |
| `muted` | `#77796F` | **Secondary text** | Meta info, captions, timestamps, helper text |
| `card` | `#FFFFFF` | **Card surface** | Cards, modals, nav bar surface, forms |
| `line` | `#E8E5D9` | **Border** | Card borders, input borders, dividers — 1px, never heavier |

**Rules:**
- Primary actions → **forest** (solid) with `card` text.
- Highlight/secondary emphasis → **terracotta** (eyebrows, badges, star fills, "match" accents).
- Page background → **cream**; cards float on it with `line` border (not shadow).
- **Banned:** gradients on surfaces/buttons, neon colors, shadows heavier than `0 4px 20px rgba(36,53,45,0.06)`, colored text on colored text, white full-page backgrounds.
- Dark panels (editorial contrast blocks, e.g. hero image side) use `forest` or `ink` as bg with `card`/`cream` text.

---

## 3. Typography

| Role | Font | Weights | Rules |
|---|---|---|---|
| **Headings** | **Playfair Display** | 500, 600, 700 (+ *italic* for accent words) | All h1–h4, hero headlines, section titles, recipe titles on detail page |
| **Body** | **DM Sans** | 400, 500 | Paragraphs, list items, form inputs, table text |
| **UI / Buttons** | **DM Sans** | 500, 600 (SemiBold) | Buttons, nav links, labels, chips, badges, tabs |

**Never:** Playfair on buttons/nav/body · DM Sans on hero/section headings · more than 2 families.

### Type scale (desktop → mobile)

| Token | Size / Line-height | Weight | Font | Use |
|---|---|---|---|---|
| `display` | 64px / 1.05 → 40px | 600–700 | Playfair | Hero headline (italic accent word allowed) |
| `h1` | 48px / 1.1 → 32px | 600 | Playfair | Page titles |
| `h2` | 36px / 1.2 → 28px | 600 | Playfair | Section titles |
| `h3` | 24px / 1.3 → 20px | 600 | Playfair | Card group titles, recipe titles (cards) |
| `h4` | 18px / 1.4 → 16px | 600 | Playfair | Small headings |
| `body` | 16px / 1.6 | 400 | DM Sans | Default copy |
| `body-sm` | 14px / 1.5 | 400 | DM Sans | Meta, secondary |
| `caption` | 12px / 1.4 | 500 | DM Sans | Eyebrows (uppercase, tracking 0.08em), timestamps |
| `button` | 14–16px / 1 | 600 | DM Sans | All buttons |

**Eyebrow pattern** (from reference): `— CHEF'S PICKS` in caption, uppercase, letter-spaced, **terracotta**.

**Spacing rhythm:** all type uses the 8px grid for margins/vertical rhythm (see §7).

---

## 4. Global Layout

### 4.1 Navigation bar (all pages)

```
┌────────────────────────────────────────────────────────────────────────┐
│ [● RecipeHub]   Discover  Search  AI Kitchen  Kitchens  Planner  Community  🔔 👤│
│  logo+wordmark   (pill nav, active = forest bg, cream text)            │
└────────────────────────────────────────────────────────────────────────┘
```

- **Surface:** `card` white, bottom border `line`, sticky top, height 64–72px.
- **Left:** logo mark (forest circle w/ utensil/leaf glyph) + "RecipeHub" in Playfair 600.
- **Center:** text links in DM Sans 500; active/hover = **pill** (`forest` bg, `cream` text, radius full, px-4 py-1.5).
- **Right:** search icon (opens overlay or navigates to search), notification bell (dropdown), avatar (menu: share a recipe, profile, my recipes, **my orders**, **kitchen dashboard**, **saved addresses**, *admin panel* for `ADMIN`, logout) — or **"Share Recipe"** forest button for logged-out state alongside Login/Join.
- **Mobile ≤ 768px:** hamburger → slide-over drawer; logo + search + avatar remain.

### 4.2 Page shell

- Max content width: **1200px** (editorial sections may go **full-bleed** within 1440px frame).
- Horizontal padding: 24px mobile → 40px desktop.
- Section vertical spacing: 80–96px desktop (64px mobile).
- Page bg: `cream`. Cards: `card` + `line` border + radius (§7).

### 4.3 Footer (public pages)

Forest background, cream text: logo + tagline, link columns (Explore / Community / Legal), social icons, © line in muted-on-dark.

---

## 5. Page Specifications

Build order: **Home first**, then Search → Recipe Detail → Community → Planner → Profile (§8).

### 5.1 Home / Discover

| Section | Spec |
|---|---|
| **Hero (editorial)** | Full-width panel, radius 18px, split layout like reference: LEFT cream/light panel with terracotta eyebrow (`— CHEF'S PICKS`), display headline mixing roman + *italic* ("Freshness in *every bite*" pattern → ours: "Discover *your next* favorite dish"), body-sm subcopy, primary **forest** CTA pill ("Explore recipes →" with circular arrow) + secondary text link; stat row: 3 stats (e.g. `1,248 RECIPES` / `12 min AVG. PREP` / `25+ CUISINES`) in Playfair numbers + caption labels; bottom eyebrow `• NOW IN SEASON`. RIGHT dark (`forest`/`ink`) organic-curve panel with hero food photo, floating **IngredientChip**s (e.g. "Spring greens · 12 min"), kcal/protein micro-badge. |
| **Search bar** | Under hero or in hero left: full-width pill input, `card` bg, `line` border, placeholder: *"What would you like to cook today?"*, forest search icon button right. Focus: forest ring 2px. |
| **Categories** | Row of 5 **CategoryCards** (Breakfast, Lunch, Dinner, Desserts, Snacks): image thumb radius 14px + label; hover image scale 1.05 (200ms). Horizontal scroll on mobile. |
| **Trending recipes** | Section header pattern: terracotta eyebrow + Playfair h2 + "View all →" link. Grid of **RecipeCards** (4-col desktop → 2-col tablet → 1.2-col snap scroll mobile). |
| **Popular home cooks** | Horizontal row of **CreatorCards** (avatar, name, recipe count, Follow forest-outline button). |
| **Featured recipes** | 1 large editorial card (2/3 width) + 2 stacked smaller — big imagery, overlay caption on gradient-free scrim (solid forest 80% opacity bar at bottom). |
| **Stats + testimonials** | "Why RecipeHub" block: stats row + up to 3 **TestimonialCard**s (real ≥4★ reviews first from `GET /testimonials`, padded with editorial quotes so the row always has 3). |
| **Empty/loading** | Skeletons matching card geometry; no spinners on initial load. |

### 5.2 Smart Ingredient Search ("What's in My Kitchen?")

| Element | Spec |
|---|---|
| **Page header** | Eyebrow `— WHAT'S IN MY KITCHEN`, Playfair h1, body subcopy. |
| **Ingredient input** | Big `card` panel: typeahead input → **IngredientChip**s (sage bg, ink text, removable ×; veg dot green / non-veg terracotta). Suggestion dropdown with alias matches. Helper: "Add everything you have on hand." |
| **Actions** | Forest primary button "Find recipes" + ghost "Clear all". |
| **Filters** | Pill filter bar: Max time (≤15/≤30/≤60), Veg/Non-veg toggle, Cuisine select, Category select — **FilterDropdown** components; active filters = forest pills w/ ×. |
| **Results** | Count line ("18 recipes match your kitchen") + sort control (Best match / Time / Rating). **RecipeCard** variant adds **match badge**: terracotta pill `80% match` top-right on image; below title a sage strip: `✓ 4/5 ingredients` + muted `needs: paneer, cream` chips. |
| **Zero state** | Illustration/empty state: "Your kitchen is empty of matches — try removing a filter or adding more ingredients." |
| **Loading** | Card skeletons, not blank screen. |

### 5.3 Recipe Details

| Element | Spec |
|---|---|
| **Hero image** | Full-width (max 1200), height 420–520px, radius 18px, object-cover. Overlay top-left: visibility badge (if private), top-right: share + save (heart) icon buttons on `card` circles. |
| **Header block** | Terracotta eyebrow (category · cuisine), Playfair h1 title, body description; **CreatorCard** inline (avatar, name, follow btn) + **RatingStars** + `(120)` count; meta row icons: ⏱ prep / cook, 🍽 servings with **serving adjuster** (− N + pill, 1–12, that scales ingredient quantities client-side; "Reset to original (N)" when changed) + **Add to planner** button (opens modal prefilled with selected servings and the slot matching the recipe category). |
| **Two-column (desktop 8/4)** | LEFT: **Ingredients checklist** (card: rows w/ checkbox, qty bold, name; serving-scaled) → **Instructions** (numbered steps: forest circle number, Playfair step title optional, body text, optional step image radius 12px). RIGHT sticky: save/share buttons, **nutrition placeholder card** (sage panel, "Nutrition info — coming soon" caption until P8/H3), "I Tried This" CTA card (terracotta outline), grocery "Add to list" button. |
| **Reviews section** | Header: `Reviews (34)` + "Write a review" forest-outline. Rating summary: big Playfair avg `4.6`, stars, distribution bars. Comment composer (avatar + input). Thread: avatar, name, time muted, body, reply/like actions; one-level replies indented with sage left rule. |
| **I Tried gallery** | Grid of attempt photos (radius 12px) with author avatar overlay + note tooltip/card. |
| **States** | Private → owner sees badge; non-owner 404 page (cream, Playfair "Recipe not found"). |

> **Implemented (P5) notes:** avg + stars + count render; **per-star distribution bars are omitted** — no per-star count endpoint exists in the FEATURES D3 contract (only avg/count), so inventing one would contradict the API spec. Thread implements reply/edit/delete/report; **comment likes are omitted** (D2 contract lists reply/edit/delete/report only).

### 5.4 Community

| Element | Spec |
|---|---|
| **Header** | h1 "Community" + tabs: **Following** / **Discover** (pill tabs, active forest). |
| **Feed** | Single column max 640px (or 2-col masonry for photo-heavy): **CreatorCard** header → image (radius 14px) → action bar (heart, comment, share — stroke icons; active heart = terracotta fill) → likes line, caption w/ name, timestamp muted; comments preview "View all 12 comments". |
| **I Tried posts** | Badge on image corner: terracotta pill "I tried this" + author's photo variant. |
| **Sidebar (desktop)** | Right rail: "Popular cooks" CreatorCards + trending tags chips. |
| **Empty state** | "Follow cooks to build your feed" + CTA to Discover. |

### 5.5 Meal Planner

| Element | Spec |
|---|---|
| **Header** | h1 "Weekly Planner" + week navigator (‹ 14–20 Dec ›) + forest "Generate grocery list" button. No decorative images (leaf/thali removed). |
| **Grid** | Desktop: 8-column grid — 110px meal-label column (BREAKFAST/LUNCH/DINNER tiles) + 7 day columns, 96px rows, 8px gap. Column headers: Playfair day + muted date. Mobile: stacked day cards (always expanded). |
| **Cell** | Empty: dashed `line` border, centered "+" with "Add Recipe" label → opens **recipe picker Modal** (search + favorites tabs), pre-filtered to the slot's category (Breakfast / Lunch / Dinner) with a **"Show all recipes"** toggle. Filled: 96px mini card (36px thumb, title truncated + hover tooltip, "N serving(s)"); hover-only ⋯ menu (replace/remove/complete) + always-visible ✕; completed → forest check badge + reduced opacity. Servings are chosen in the Add-to-planner modal / picker (1–12, prefilled with the recipe's servings). |
| **Grocery card** | Sticky right rail (340px; stacks below grid on mobile): header with `done / total` pill + progress bar + % label; scrollable body of collapsible category groups (icon + name + count); rows (checkbox, qty, name, origins in `title` tooltip "Needed for: …"), checked → muted + strikethrough; footer: `+ Add Item`, Clear list (confirm modal), Download (.txt/.csv/print). |
| **Nutrition summary** | Sage bar (`#EEF3E2`) below planner: Flame `~{kcal} kcal`, Dumbbell `~{protein}g`, Leaf "Healthy & Balanced" — totals via `sumNutrition` over the week's planned entries. |
| **Interaction** | **Click-to-add is the primary flow.** Drag-and-drop is an optional enhancement (P8, `@dnd-kit`) — design cells with `cursor-grab` affordance only if implemented. |
| **Empty week** | Centered empty state + "Plan your first meal" CTA. |

> **Implemented notes (P6 + ROUND 2 + Dec 2026):** mobile renders **stacked day cards** and the grocery checklist **stacks below the grid** (no modal). ROUND 2 redesign: 96px cells with meal-label column, origins moved to a hover tooltip, grocery card rebuilt (grouped categories, exports, clear-list), weekly nutrition summary bar added. Dec 2026 fix: the cell itself stays display-only, while servings are chosen in the slot-category-filtered picker and the recipe-detail **Add to planner** modal (1–12 stepper, "Show all recipes" toggle, recipe category pre-selects the slot); the recipe detail serving adjuster (1–12) scales ingredients and offers "Reset to original (N)".

### 5.6 User Profile

| Element | Spec |
|---|---|
| **Header card** | `card` panel radius 18px: large avatar (96px, ring sage), Playfair name, `@username` muted, bio body; stats row (Playfair numbers): **Recipes · Followers · Following**; buttons: Edit profile (owner) / Follow + Message (visitor); interest chips (sage pills). |
| **Tabs** | Recipes · Saved · Collections (owner) / Recipes · Attempts (visitor) — pill tabs. |
| **Grid** | RecipeCard grid (3-col → 2 → 1). Private owner-only cards get forest "Private" badge. |
| **Empty** | Per-tab empty states w/ icon + CTA. |

### 5.7 AI Kitchen Assistant (`/ai`) ★

| Element | Spec |
|---|---|
| **Header** | PageHeader: eyebrow "AI kitchen assistant", title "Tell us what's in your *kitchen*" (accent-green italic), description explaining the one-line input. |
| **Input panel** | `card` rounded-card (max-w 3xl): uppercase label + 3-row textarea (`cream/60` fill, forest focus ring, maxLength 500) + **example chips** (sage-tint pills that fill the textarea, lead chip "rice and chicken") + filter row — time `<select>` (Any / ≤15 / ≤30 / ≤60), "Vegetarian only" checkbox, primary "What can I cook?" button with Sparkles icon. Helper note below: salt, oil, water and basic spices are assumed; every other listed ingredient is required. |
| **Status banners** | Below the panel (max-w 3xl): `aiAssisted: false` → **sage banner** "Smart-match mode…"; `matchMode: 'closest'` → **tint banner** "Closest matches — no recipe uses everything you entered yet…"; `tip` → **tint banner** with terracotta ChefHat icon + tip sentence. |
| **Results** | Count line ("N ready-to-cook picks — ranked by match, cooking time and rating" for complete, or "N closest matches — ranked by fewest missing ingredients" for closest) + RecipeCard grid (1 → 2 → 3 → 4 cols, same rhythm as Search). Each card wrapped with a meta row: readiness label (`Ready to cook` or `Needs N more`, muted) + **Add to planner** outline button; missing ingredients listed under the card (muted xs). Card `totalMin` overridden with the blended time, `match` from the response. |
| **Loading / empty / error** | 4× RecipeCardSkeleton while pending; EmptyState "Nothing matches that pantry yet" (chef hat) on `[]`; EmptyState "Couldn't reach the kitchen" + Retry on request failure. |
| **Add-to-planner modal** | Modal (reuse): "Plan *title*" — 7 day pills (`formatDay`, today marked) + 3 slot pills (Breakfast/Lunch/Dinner; default = slot matching the recipe category) + 1–12 servings stepper prefilled with the recipe's servings; footer ghost Cancel + primary "Add to plan" → ensures week plan (`GET` auto-creates) then `PUT` entry with chosen servings; success toast echoes slot + day. Logged-out click → `/login`. |
| **Entry points** | Home hero secondary link (Sparkles + "Cook with what you have"), Search page sage banner card, NavBar "AI Kitchen" pill (desktop + mobile drawer). |

### 5.8 Cloud Kitchen Marketplace (`/kitchens`, `/kitchens/:slug`, `/orders`, `/orders/:id`, `/kitchen`, `/addresses`, `/admin`) ★

| Element | Spec |
|---|---|
| **Kitchens browse (`/kitchens`)** | PageHeader (eyebrow "Cloud kitchens", title "Food from our *cloud kitchens*") + intro card "Run a home kitchen?" (tint icon circle, copy, **Open your kitchen** button → `/kitchen`) + card grid (1 → 2 → 3 cols): image `h-44` on `bg-sage` with hover zoom, top-left `bg-card` pill "Open now" (`text-veg`) / "Closed" (`text-terracotta`), Playfair name, uppercase `area · by @owner`, tagline, footer `N dishes · from ₹X` + accent "See menu →". |
| **Kitchen detail (`/kitchens/:slug`)** | Back link "All kitchens" → banner card (image column + Playfair name + open pill + `area · by name (@username)` + tagline + dish count/starting price) → closed-kitchen notice (`terracotta/10` on `terracotta/30`) → 2-col `[1fr_340px]`: **category-grouped menu sections** (Playfair category heading + item count; dish rows with 80px thumb on `bg-sage`, veg/non-veg dot marker, name, 2-line description, `₹price · N min`, "Add" outline button ↔ `− qty +` rounded-full stepper capped at 20) and **sticky cart card** (line items `name × qty` + line total, Subtotal / Delivery / bold Total, accent "Proceed to checkout · Cash on delivery", guest sign-in hint). Empty menu message when all dishes are sold out; closed kitchen disables Add + checkout. |
| **Checkout modal** | `Modal` ("Checkout") from `CheckoutModal.tsx`: order summary on `tint`, Delivery address section with saved-address radio cards (label, Default pill, recipient + phone, one-line address; default preselected) + "Use a new address" radio revealing `AddressFields` and "Save this address" checkbox, "Manage addresses" link, optional kitchen note, COD hint; footer Cancel + "Place order · ₹X COD". Inline terracotta error banner; upload/save pending states. |
| **Address fields & book (`/addresses`)** | `AddressFields`: 2-col grid — full name, mobile, PIN (digits-only capped), flat/building, street/area, landmark, city, state — inputs `rounded-xl border border-forest/10 bg-card`, labels uppercase muted. `AddressesPage`: PageHeader ("Saved *delivery addresses*") + max-w-4xl 2-col cards (label, Default pill, recipient, lines, landmark, city/state/PIN, phone, edit/delete icon buttons, "Set as default" link); `AddressFormModal` adds label datalist (Home/Work/Other) + default checkbox; EmptyState "No saved addresses yet". |
| **StatusPill** | Order-status badge: `rounded-full px-3 py-1 text-xs font-semibold`; active statuses on `tint` with forest text, delivered on `veg`-tinted, cancelled on `terracotta`-tinted; plus dot indicator. Used in orders list, tracking, dashboard, admin. |
| **My orders (`/orders`)** | PageHeader (eyebrow "My orders") + max-w-4xl stack of order cards: kitchen name (Playfair), `area · placed {relative time}`, StatusPill right, one-line item summary, bold total + accent "Track order →". Polls 15 s. |
| **Order tracking (`/orders/:id`)** | PageHeader (eyebrow "Order tracking" / "Order management" for owner/admin) + 2-col `[1fr_320px]`: **status card** — StatusPill, "Live · refreshes every 10s" spinner hint (active orders only), 6-node horizontal **stepper** (`Placed → Accepted → Preparing → Ready → Out for delivery → Delivered`; reached = filled `forest-deep` circle + `bg-forest-deep` connector, current node gets `ring-4 ring-forest-deep/15`, each reached node shows its event time; `CANCELLED` replaces it with a `terracotta/10` banner including cancel time), role-aware action buttons (`next` status = primary, cancel/reject = outline); **items card** — lines + Subtotal / Delivery / "Total (cash on delivery)"; **aside** — Delivery details: kitchen link, structured address (recipient, phone, lines, landmark, city/state/PIN), note, ordered-by, **Status timeline** (vertical olive line with dots + status + timestamp). Back link: admin → `/admin`, owner → `/kitchen`, customer → `/orders`. |
| **Owner dashboard (`/kitchen`)** | PageHeader (eyebrow "Owner dashboard", title "Your kitchen, *live*") → "My kitchens" header + **Open another kitchen** outline button → "My kitchens" cards (name, `area · N dishes`, moderation status pill (Open/Closed when approved, else `Pending review` / `Rejected`), **Close/Open kitchen** `Power` toggle only when approved, **Edit profile** (or **Update & resubmit** after rejection), **Manage menu** expander opening `DishManager`, "View menu →" only when approved; pending helper card and rejected banner with admin review note) → "Incoming orders" (header + "Refreshes every 10 seconds"): order cards with customer + `@username`, kitchen · placed time, StatusPill, items, `bg-tint` structured delivery block (recipient/phone, lines, landmark, city/PIN, Note), `total · COD`, next-status buttons, "Open order →". Empty orders card; non-owner EmptyState "Open your cloud kitchen" with **Open a kitchen** action (opens `OpenKitchenModal`). |
| **Open kitchen modal (`OpenKitchenModal`)** | Self-service onboarding/edit dialog: intro copy ("starts pending admin review — add dishes and submit it for approval"), name, area, tagline, cover preview + URL input + "Upload cover" label (JPEG/PNG/WebP ≤5 MB) + Remove photo; footer Cancel + "Submit kitchen" ("Save changes" in edit mode); inline terracotta error banner, upload/save pending states. Success toast for create ("… submitted for review — add dishes while you wait") or save; invalidates `['my-kitchens']`, `['kitchens']`, `['kitchen']`, `['admin-kitchens']`, `['admin-stats']`. |
| **Dish manager (`DishManager` / `DishFormModal`)** | Inline card used by `/kitchen` and `/admin`: header "Menu · N dishes" + "Add dish" button; rows with 56px thumb, veg dot, name, category pill, Sold out pill when unavailable, price + prep time, one-line description; "Mark sold out"/"Make available" outline toggle + edit/delete icon buttons. Modal form: name, category datalist, price ₹ (converted to paise), description, prep time, veg/available checkboxes, photo preview + URL input + "Upload image" label (JPEG/PNG/WebP ≤5 MB) + Remove photo. Modal `max-w-lg`, scrolls within `85vh`. |
| **Admin panel (`/admin`)** | Non-admin → `ShieldCheck` EmptyState "Admins only"; PageHeader (eyebrow "Admin panel", title "Marketplace *operations*") → 6 summary cards (Users incl. banned count, Kitchens incl. awaiting review, Open now, Orders, Active orders, Delivered revenue) → **Kitchens** list (status badge `Pending review`/`Approved`/`Rejected`, moderation review note, **Approve** / **Reject** actions with optional note prompt, open/close toggle for approved only, **Manage menu** expander opening `DishManager`, "View menu →" when approved) → **Users** section (search by name/username/email, role/banned badges, join date, kitchen/order counts, **Make admin** / **Remove admin** and **Ban user** / **Unban** actions with reason/confirm prompt; self row disabled) → **All orders** with status filter pills (`All` + 7 statuses with counts; active = forest-deep pill), order cards with customer, kitchen, placed time, StatusPill, items, structured delivery block, total · COD, next-status buttons (`Cancel order` etc.), "Open order →"; stats 30 s + orders 10 s polling. |
| **States** | Skeletons matching each layout; EmptyStates: no kitchens, kitchen not found, no orders (→ Browse kitchens), order not found, no orders yet (owner/admin), non-owner dashboard ("Open your cloud kitchen" → modal), no saved addresses, no matching users, admins only; pending/rejected owner helper banners with review note; error + Retry on every query. |
| **Entry points** | NavBar "Kitchens" pill (desktop + mobile drawer); home "Cloud kitchens" section on `bg-tint` (up to 3 kitchen cards + "Browse all kitchens"); `/kitchens` intro card "Run a home kitchen?"; account menu "My orders", "Kitchen dashboard", "Saved addresses", and "Admin panel" (ADMIN only); post-checkout redirect to `/orders/:id`. |

---

### 5.9 Dish reviews, owner replies & moderation (M11)

| Element | Spec |
|---|---|
| **Kitchen detail reviews (`/kitchens/:slug`)** | Dish rows show verified star average/count when visible reviews exist. A recent-reviews section lists visible reviews newest-first with reviewer name, stars, comment, dish name, optional kitchen-owner reply (with reply timestamp) and a report action (`ReportModal` targeting `DISH_REVIEW`). |
| **Owner replies** | When the signed-in user owns the kitchen, each visible review exposes an inline "Reply" / "Edit reply" control (textarea max 500 chars, Save/Cancel). Submits `PATCH /reviews/:reviewId/reply`; success toast and query invalidation. Hidden reviews show no reply control. |
| **Order reviews (`/orders/:id`)** | For the customer's `DELIVERED` order, each item without a review shows an inline review form (1–5 star selector, optional comment ≤ 500 chars, Submit). Existing reviews render with stars, comment, owner reply and a `Hidden by moderation` status when not public. Successful creation toasts and refreshes the order. |
| **Owner flagged dishes (`DishManager`)** | Dish rows with `flaggedForReview` render a "Needs attention" warning badge and the stored `flagReason` so owners can address quality/report issues. |
| **Admin moderation (`/admin`)** | Reports section with status/target filter and triage actions (`Reviewed`, `Resolved`, `Dismissed`) showing target summary/status and optional note. Dish reviews section lists visible/hidden reviews with hide/restore action and moderation note; flagged dishes surface alongside with their reason. Stats/order polling remains unchanged. |

---

## 6. Component Library

All components shared, Storybook-style documented in code (JSDoc), built in `apps/web/src/components/` + feature folders. Minimum states listed.

| # | Component | Anatomy | Variants / States |
|---|---|---|---|
| 1 | **Button** | label + optional left/right icon, radius full (pill) or 12px | `primary` forest · `accent` terracotta · `outline` forest border · `ghost` · `icon` circle; sizes sm/md/lg; disabled 50% opacity; hover: darken 8%, active: scale 0.98; transition 150ms |
| 2 | **RecipeCard** | image (4:3, radius 14px, hover scale 1.04) → body: category caption terracotta, Playfair h3 title (2-line clamp), meta row (time · servings), footer (creator avatar+name, rating stars, heart) | with/without **match badge** · featured (large) · skeleton · private badge |
| 3 | **CategoryCard** | square-ish image radius 14px + centered label overlay or below | hover zoom · active (forest ring) |
| 4 | **SearchBar** | pill input, left search icon, right clear/action button | sm (nav) / lg (hero); focus ring forest 2px; loading spinner variant |
| 5 | **IngredientChip** | sage pill, dot (veg `#4A7C59` / non-veg terracotta), label, optional × remove | input-chip · display-chip (no ×) · suggestion dropdown row |
| 6 | **RatingStars** | 5 stars, filled = terracotta, empty = line, half supported | interactive (hover preview) · read-only · size sm/md/lg; optional count text |
| 7 | **CreatorCard** | avatar circle, name (DM Sans 600), sub meta (recipes count muted), follow Button | horizontal (feed) · vertical (sidebar) · compact (comment) |
| 8 | **FilterDropdown** | trigger pill (label + chevron) → popover list (checkbox/radio options) | multi/single select; active trigger = forest pill; clear × |
| 9 | **Modal / Dialog** | centered `card` radius 16px, backdrop `ink`/40%, header (Playfair h3 + ×), body, footer actions; max-h w/ internal scroll | sizes sm/md/lg; focus trap; Esc closes; used by: recipe picker, write review, report, image preview |
| 10 | **NotificationDropdown** | bell icon w/ terracotta count dot → panel 360px: item rows (avatar, text, time; unread = sage bg) | empty state "You're all caught up ✨" |
| 11 | **RecipeUploadForm** | multi-step or single long form in `card`: cover dropzone (dashed `line`, preview), title/desc, meta grid (times/servings/cat/cuisine), dynamic ingredient rows (chip input + qty + unit), instruction steps (reorderable list), visibility radio | draft/saving states; field errors terracotta text below input |
| 12 | **EmptyState** | centered: icon/illustration (sand tones), Playfair h3, body muted, optional Button | per-context copy (no recipes, no results, no comments, empty plan…) |
| 13 | **Skeleton** | pulsing sage blocks matching card/form geometry | RecipeCard · text lines · avatar |
| 14 | **Tabs / PillNav** | row of pill buttons; active forest/cream | underline variant optional for profile |
| 15 | **Badge** | caption uppercase pill | `match` terracotta · `private` forest · `veg` green · `new` sage |
| 16 | **Toast** | bottom-right stack: `ink` bg, cream text, radius 12px, auto-dismiss 3s | success / error / info |
| 17 | **StatusPill** | order-status badge (`rounded-full`, xs semibold, dot + label) — `features/orders/StatusPill.tsx` | placed/accepted/preparing/ready/out-for-delivery/delivered/cancelled tones |
| 18 | **OrderAddress** | `bg-tint` delivery snapshot block (recipient + phone, address lines, landmark, city/state/PIN, optional note) — `features/orders/OrderAddress.tsx` | used on owner dashboard and admin order cards |
| 19 | **AddressFields** | structured 2-col address input grid (name, phone, PIN, flat, street, landmark, city, state) with digits-only masking — `features/addresses/AddressFields.tsx` | shared by checkout new-address form and address book modal |
| 20 | **CheckoutModal** | COD checkout dialog with saved-address radio cards, new-address reveal, save checkbox, kitchen note — `features/kitchens/CheckoutModal.tsx` | loading addresses / empty saved list / inline error / placing |
| 21 | **DishManager + DishFormModal** | inline menu table with availability toggle + modal add/edit form (photo upload/URL, ₹ ↔ paise, category datalist) — `features/kitchen/` | owner + admin; uploading / saving / delete-confirm states |
| 22 | **AdminDashboardPage** | `/admin` panel: 6 stat cards, kitchen moderation + menu manager, searchable users with role/ban controls, filterable all-orders list — `features/admin/AdminDashboardPage.tsx` | non-admin "Admins only" state; review/role/ban prompts + toasts; 10 s order polling |
| 23 | **OpenKitchenModal** | self-service kitchen onboarding/edit dialog (name, area, tagline, cover upload/URL preview) — `features/kitchen/OpenKitchenModal.tsx` | uploading / saving / inline error states; creates pending kitchen or saves profile/resubmission |

**Iconography:** single stroke set (Lucide or Phosphor), 20px default, stroke 1.5–1.75, color = ink or muted; active like/save = terracotta fill. No mixed icon libraries, no emoji as UI icons (emoji only in empty-state copy if at all).

---

## 7. Design Rules (binding)

1. **8px spacing system** — all paddings/margins/gaps ∈ {4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96}. Optical 12px allowed inside tight controls only.
2. **Border radius:** cards/images/panels **14–18px**; inputs/buttons pills (**full**) or 12px; modals 16px; badges/chips full. Stay in 12–18px band for rounded rectangles.
3. **Borders over shadows:** default elevation = `1px solid line`. Shadow allowed only: `0 4px 20px rgba(36,53,45,0.06)` on modals/dropdowns/sticky nav on scroll. **No** colored/glow shadows.
4. **Motion:** transitions **150–200ms ease**; hover: buttons darken, cards lift `translateY(-2px)` or image zoom `scale(1.04)`, chips bg shift; respect `prefers-reduced-motion`. No parallax, no bouncy springs.
5. **States on every interactive component:** default, hover, active, focus-visible (2px forest ring, 2px offset), disabled, loading where async (buttons show spinner).
6. **Every data view has:** loading skeletons, empty state, error state (with retry), and success.
7. **Accessibility:** body text contrast ≥ 4.5:1 (ink on cream ✓, muted on cream only for ≥14px secondary), buttons ≥ 4.5:1 (cream on forest ✓), all images have alt, icons have aria-labels, modals focus-trapped, form errors associated via `aria-describedby`.
8. **Responsive:** desktop-first — design at **1440**, adapt 1024 (nav compress, grids −1 col), 768 (drawer nav, 2-col, stacked detail), 360 (single column, snap-scroll rows, sticky CTA bars). Touch targets ≥ 44px.
9. **Photography:** realistic, warm-lit food photos only; consistent aspect ratios per context (cards 4:3, hero 16:9 or panel-fill, attempts 1:1); no heavy filters; object-cover with sensible focal point.
10. **Copy:** sentence case for buttons ("Save recipe"), Title Case for nav, uppercase+tracking only for caption eyebrows; voice = warm, confident, short.

---

## 8. Build Order (frontend)

| # | Page | Depends on phase | Notes |
|---|---|---|---|
| 1 | **Home / Discover** | P3 (needs recipe data; can build with mock/seed early) | ✅ establishes the full design language first — hero, sections, cards |
| 2 | Auth pages (login/register) | P2 | ✅ simple, tokens applied from day one |
| 3 | Smart Ingredient Search | P4 | ✅ chip input + match badges |
| 4 | Recipe Details (+ upload form) | P3 | ✅ long-form editorial layout (reviews/attempts added in P5) |
| 5 | Community feed | P5 | ✅ Following/Discover + popular cooks rail |
| 6 | Meal Planner + grocery | P6 | ✅ 7×3 grid, picker modal, grocery sidebar |
| 7 | Profile | P2 (shell) → P5 (tabs filled) | ✅ recipes/saved/attempts tabs |
| 8 | Cloud Kitchen Marketplace (`/kitchens`, `/kitchens/:slug`, `/orders`, `/orders/:id`, `/kitchen`, `/addresses`, `/admin`) | P9 (leader feedback) | ✅ browse → category-grouped menu → saved-address COD checkout → live tracking stepper + timeline → self-service kitchen onboarding with approval status/resubmission + owner dashboard + menu manager → admin panel with stats, kitchen moderation, user role/ban management and orders |
| 9 | AI Kitchen Assistant (`/ai`) | P7 AI push | ✅ one-line pantry input + results grid |

Rule: **set up tokens + fonts + Button/Card primitives in Phase 1** before any page work (see ROADMAP P1).

---

## 9. Paste-Ready Setup (Phase 1)

### 9.1 Google Fonts (`apps/web/src/index.css` top)

```css
@import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,600;1,700&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600&display=swap');
```

### 9.2 Tailwind theme (`apps/web/tailwind.config.js`)

```js
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        forest:    '#183D32',
        cream:     '#F8F5ED',
        terracotta:'#D97745',
        sage:      '#E9EDE3',
        sand:      '#D8C9AE',
        ink:       '#24352D',
        muted:     '#77796F',
        card:      '#FFFFFF',
        line:      '#E8E5D9',
        veg:       '#4A7C59',
      },
      fontFamily: {
        heading: ['"Playfair Display"', 'serif'],
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        card: '14px',
        panel: '18px',
      },
      boxShadow: {
        soft: '0 4px 20px rgba(36,53,45,0.06)',
      },
      maxWidth: {
        content: '1200px',
      },
      transitionDuration: {
        DEFAULT: '150ms',
      },
    },
  },
  plugins: [],
};
```

### 9.3 Usage conventions

```tsx
<h1 className="font-heading text-4xl font-semibold text-forest">…</h1>
<button className="bg-forest text-cream font-semibold rounded-full px-6 py-3 hover:bg-[#0F2C24]">…</button>
<span className="text-caption uppercase tracking-[0.08em] text-terracotta">— Chef's picks</span>
<div className="bg-card border border-line rounded-card p-6">…</div>
<section className="bg-cream py-24">…</section>
```

Heading font = `font-heading` · body default = `font-sans` · colors by token name only (no arbitrary hex in components except hover shades of tokens).

---

## 10. Scope Guards

| Item | Status |
|---|---|
| Nutrition info card on Recipe Details | **Placeholder only** — sage panel with "coming soon" caption until Phase 8 (H3) |
| Drag-and-drop meal scheduling | **Optional enhancement (P8)** — click-to-add via picker modal is the required flow (see FEATURES E2) |
| Dark mode | **Out of scope** — cream light theme only |
| Motion-rich marketing animations | Out of scope — subtle transitions only |
| Google login button styling | Include in auth pages when H6 ships; forest "G" outline button |

---

## 11. Design QA Checklist (run in Phase 7)

- [ ] All colors from tokens only — grep for `#` hexes in `src/` = only tokens file + allowed hover shades
- [ ] All headings `font-heading`, all buttons `font-semibold font-sans`
- [ ] 8px spacing audit on page paddings/section gaps
- [ ] Radius within 12–18px band (or pill)
- [ ] No banned gradients/heavy shadows/neon
- [ ] Every list view: skeleton + empty + error states present
- [ ] Contrast spot-check (muted text ≥ 14px; cream-on-forest buttons)
- [ ] Responsive pass: 1440 / 1024 / 768 / 360 — no overflow, tap targets ≥ 44px
- [ ] Hover/focus-visible on all interactive elements
- [ ] Icons: single library, consistent size
- [ ] Home/Discover matches editorial hero pattern (eyebrow + display serif + stats + dark image panel)

---

*This document is binding for all frontend work. When in doubt: more whitespace, fewer colors, bigger images, serif for voice — sans for function.*
