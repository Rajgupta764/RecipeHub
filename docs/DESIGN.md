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
┌──────────────────────────────────────────────────────────────────┐
│ [● RecipeHub]      Discover  Search  Planner  Community   🔔 👤 │
│  logo+wordmark     (pill nav, active = forest bg, cream text)   │
└──────────────────────────────────────────────────────────────────┘
```

- **Surface:** `card` white, bottom border `line`, sticky top, height 64–72px.
- **Left:** logo mark (forest circle w/ utensil/leaf glyph) + "RecipeHub" in Playfair 600.
- **Center:** text links in DM Sans 500; active/hover = **pill** (`forest` bg, `cream` text, radius full, px-4 py-1.5).
- **Right:** search icon (opens overlay or navigates to search), notification bell (dropdown), avatar (menu: profile, my recipes, saved, logout) — or **"Share Recipe"** forest button for logged-out state alongside Login/Join.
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
| **Header block** | Terracotta eyebrow (category · cuisine), Playfair h1 title, body description; **CreatorCard** inline (avatar, name, follow btn) + **RatingStars** + `(120)` count; meta row icons: ⏱ prep / cook, 🍽 servings with **serving adjuster** (− 4 + pill that scales ingredient quantities client-side). |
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
| **Header** | h1 "Weekly Planner" + week navigator (‹ 14–20 Dec ›) + forest "Generate grocery list" button. |
| **Grid** | 7-day × 3-slot table (desktop) / day accordion (mobile). Column headers: Playfair day + muted date. Slot labels: caption uppercase (BREAKFAST/LUNCH/DINNER). |
| **Cell** | Empty: dashed `line` border, sage hover, centered "+ Add" → opens **recipe picker Modal** (search + favorites tabs). Filled: mini card (thumb 48px, recipe title body-sm, servings pill ×2), actions on hover: swap, complete ✓, remove. Completed: forest check + reduced opacity. |
| **Grocery sidebar** | Right panel (or modal on mobile): checklist w/ progress bar (`6/14` terracotta fill), item rows (checkbox, qty bold, name, origin recipe muted), manual "+ Add item" row. Checked: muted + strikethrough. |
| **Interaction** | **Click-to-add is the primary flow.** Drag-and-drop is an optional enhancement (P8, `@dnd-kit`) — design cells with `cursor-grab` affordance only if implemented. |

> **Implemented (P6) notes:** mobile renders **stacked day cards** (always expanded) instead of a collapsible accordion; the grocery checklist **stacks below the grid on mobile** instead of opening as a modal. All other §5.5 elements (navigator, picker tabs, servings stepper, hover actions, terracotta progress bar, origins line) are built.
| **Empty week** | Centered empty state + "Plan your first meal" CTA. |

### 5.6 User Profile

| Element | Spec |
|---|---|
| **Header card** | `card` panel radius 18px: large avatar (96px, ring sage), Playfair name, `@username` muted, bio body; stats row (Playfair numbers): **Recipes · Followers · Following**; buttons: Edit profile (owner) / Follow + Message (visitor); interest chips (sage pills). |
| **Tabs** | Recipes · Saved · Collections (owner) / Recipes · Attempts (visitor) — pill tabs. |
| **Grid** | RecipeCard grid (3-col → 2 → 1). Private owner-only cards get forest "Private" badge. |
| **Empty** | Per-tab empty states w/ icon + CTA. |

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
