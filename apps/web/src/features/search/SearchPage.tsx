import { useQuery } from '@tanstack/react-query';
import { Salad, Search, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { RecipeCard, type RecipeCardData } from '../../components/ui/RecipeCard';
import { RecipeCardSkeleton } from '../../components/ui/Skeleton';
import {
  fetchCatalog,
  searchByIngredients,
  searchIngredients,
  textSearch,
  toCardData,
  type IngredientSuggestion,
  type MatchInfo,
  type RecipeSummary,
} from '../../lib/recipes';

interface Chip {
  key: string;
  id?: string;
  name: string;
  isVeg?: boolean;
}

const MAX_TIMES = [15, 30, 60] as const;

function chipFromSuggestion(s: IngredientSuggestion): Chip {
  return { key: s.id, id: s.id, name: s.name, isVeg: s.isVeg };
}

/** Enter with free text accepts comma-separated lists ("potato, onion, rice"). */
function chipsFromText(text: string): Chip[] {
  return text
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((name) => ({ key: name.toLowerCase(), name }));
}

function cardData(recipe: RecipeSummary, match?: MatchInfo): RecipeCardData {
  return {
    ...toCardData(recipe),
    ...(match
      ? {
          match: {
            percent: match.percent,
            matched: match.matched,
            total: match.total,
            missing: match.missing,
          },
        }
      : {}),
  };
}

export function SearchPage() {
  const [params] = useSearchParams();
  const textQ = params.get('q')?.trim() ?? '';
  const categoryParam = params.get('category') ?? '';

  const [chips, setChips] = useState<Chip[]>([]);
  const [input, setInput] = useState('');
  const [submitted, setSubmitted] = useState(false);

  // A fresh ?q= (from the home search box or history) must show text results —
  // never stale kitchen chips. Render-time adjustment, same as FollowButton.
  const [seenQ, setSeenQ] = useState(textQ);
  if (textQ !== seenQ) {
    setSeenQ(textQ);
    if (textQ) {
      setChips([]);
      setSubmitted(false);
    }
  }

  const [maxTime, setMaxTime] = useState<number | null>(null);
  const [veg, setVeg] = useState<boolean | null>(null);
  const [cuisine, setCuisine] = useState('');
  // User's explicit choice wins; otherwise follow ?category= from the home page.
  const [userCategory, setUserCategory] = useState<string | undefined>(undefined);
  const category = userCategory ?? categoryParam;
  const [sort, setSort] = useState<'match' | 'time' | 'rating'>('match');

  // Typeahead (alias-aware server lookup, debounced 250 ms).
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<IngredientSuggestion[]>([]);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function onDocClick(event: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    if (!open || input.trim().length < 2) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      void searchIngredients(input.trim())
        .then(setSuggestions)
        .catch(() => setSuggestions([]));
    }, 250);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [input, open]);

  const filters = {
    ...(maxTime !== null ? { maxTotalTime: maxTime } : {}),
    ...(veg !== null ? { veg } : {}),
    ...(cuisine ? { cuisine } : {}),
    ...(category ? { category } : {}),
  };

  const catalog = useQuery({
    queryKey: ['catalog'],
    queryFn: fetchCatalog,
    staleTime: 5 * 60_000,
  });

  const kitchenActive = submitted && chips.length > 0;

  const kitchen = useQuery({
    queryKey: ['kitchen-search', chips.map((c) => c.key), filters, sort],
    queryFn: () =>
      searchByIngredients({
        ingredients: chips.map((c) => c.id ?? c.name),
        filters,
        sort,
        limit: 20,
      }),
    enabled: kitchenActive,
  });

  const list = useQuery({
    queryKey: ['search-list', textQ, filters],
    queryFn: () => textSearch({ q: textQ || undefined, ...filters, limit: 20 }),
    enabled: !kitchenActive,
  });

  const addChips = (next: Chip[]) => {
    setChips((prev) => {
      const keys = new Set(prev.map((c) => c.key));
      const merged = [...prev];
      for (const chip of next) {
        if (!keys.has(chip.key)) {
          keys.add(chip.key);
          merged.push(chip);
        }
      }
      return merged.slice(0, 15);
    });
  };

  const removeChip = (key: string) => setChips((prev) => prev.filter((c) => c.key !== key));

  const handleEnter = () => {
    if (open && active >= 0 && suggestions[active]) {
      addChips([chipFromSuggestion(suggestions[active])]);
      setInput('');
      setActive(-1);
      setOpen(false);
      setSubmitted(true);
      return;
    }
    const next = chipsFromText(input);
    if (next.length > 0) {
      addChips(next);
      setInput('');
      setActive(-1);
      setSubmitted(true);
    }
  };

  const clearAll = () => {
    setChips([]);
    setInput('');
    setSubmitted(false);
    setMaxTime(null);
    setVeg(null);
    setCuisine('');
    setUserCategory('');
    setSort('match');
  };

  const results = kitchenActive ? kitchen : list;
  const cards = kitchenActive
    ? (kitchen.data?.items ?? []).map((s) => cardData(s.recipe, s.match))
    : (list.data?.items ?? []).map((r) => cardData(r));
  const total = results.data?.meta.total ?? 0;
  const loading = results.isPending;

  const cuisineLabel =
    catalog.data?.cuisines.find((c) => c.id === cuisine || c.slug === cuisine)?.name ?? cuisine;
  const categoryLabel =
    catalog.data?.categories.find((c) => c.id === category || c.slug === category)?.name ??
    category;

  const countLabel = kitchenActive
    ? `${total} recipe${total === 1 ? '' : 's'} match your kitchen`
    : textQ
      ? `${total} result${total === 1 ? '' : 's'} for “${textQ}”`
      : category
        ? `${total} recipe${total === 1 ? '' : 's'} in ${categoryLabel}`
        : `${total} recipe${total === 1 ? '' : 's'}`;

  const activeFilters: { key: string; label: string; onClear: () => void }[] = [];
  if (maxTime !== null) {
    activeFilters.push({ key: 'time', label: `≤ ${maxTime} min`, onClear: () => setMaxTime(null) });
  }
  if (veg !== null) {
    activeFilters.push({
      key: 'veg',
      label: veg ? 'Veg' : 'Non-veg',
      onClear: () => setVeg(null),
    });
  }
  if (cuisine) {
    activeFilters.push({ key: 'cuisine', label: cuisineLabel, onClear: () => setCuisine('') });
  }
  if (category) {
    activeFilters.push({ key: 'category', label: categoryLabel, onClear: () => setUserCategory('') });
  }

  const hasAnyFilter =
    maxTime !== null || veg !== null || cuisine !== '' || category !== '';

  return (
    <>
      <PageHeader
        eyebrow="What's in my kitchen"
        title={
          <>
            Cook with what you <span className="italic text-accent-green">have</span>
          </>
        }
        description="Add your available ingredients — we'll rank recipes by match percentage and show exactly what's missing."
        crumbs={[{ label: 'Kitchen search' }]}
      />

      <div className="container-page section">
        {/* AI Kitchen Assistant entry (C6) */}
        <Link
          to="/ai"
          className="group mb-6 flex max-w-3xl items-center justify-between gap-4 rounded-card border border-forest/10 bg-sage px-5 py-4 transition-shadow hover:shadow-soft"
        >
          <span className="flex items-start gap-3">
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-terracotta" aria-hidden />
            <span>
              <span className="block text-sm font-semibold text-forest-deep">
                Short on time? Describe your kitchen in one sentence
              </span>
              <span className="block text-xs text-muted-grey">
                The AI assistant turns "2 potatoes, 1 onion" into ranked picks with a shopping list.
              </span>
            </span>
          </span>
          <span className="shrink-0 text-sm font-semibold text-forest-deep group-hover:underline">
            Try it →
          </span>
        </Link>

        {/* Ingredient input panel (DESIGN §5.2) */}
        <div ref={boxRef} className="max-w-3xl rounded-card border border-forest/10 bg-card p-6 shadow-soft">
          <label htmlFor="kitchen-input" className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">
            Your ingredients
          </label>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <span
              key={chip.key}
              className="flex items-center gap-1.5 rounded-full bg-tint px-3 py-1.5 text-sm text-ink-deep"
            >
              {chip.isVeg !== undefined && (
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${chip.isVeg ? 'bg-veg' : 'bg-terracotta'}`}
                  aria-hidden
                />
              )}
              {chip.name}
              <button
                type="button"
                aria-label={`Remove ${chip.name}`}
                onClick={() => removeChip(chip.key)}
                className="cursor-pointer rounded-full p-0.5 hover:bg-card"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </span>
          ))}
          <div className="relative w-full min-w-0 sm:w-auto sm:min-w-[240px] sm:flex-1">
            <input
              id="kitchen-input"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setOpen(true);
                setActive(-1);
                if (e.target.value.trim().length < 2) setSuggestions([]);
              }}
              onFocus={() => setOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setActive((i) => Math.min(i + 1, suggestions.length - 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setActive((i) => Math.max(i - 1, -1));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  handleEnter();
                } else if (e.key === 'Escape') {
                  setOpen(false);
                }
              }}
              placeholder={chips.length > 0 ? 'Add another…' : 'e.g. potato, onion, tomato, rice…'}
              aria-label="Ingredient"
              autoComplete="off"
              className="h-10 w-full rounded-full border border-forest/10 bg-card px-4 text-sm text-ink-deep outline-none transition-all placeholder:text-muted-grey focus:border-accent-green focus:ring-2 focus:ring-accent-green/20"
            />
            {open && input.trim().length >= 2 && suggestions.length > 0 && (
              <ul className="absolute left-0 top-12 z-30 max-h-52 w-full overflow-auto rounded-xl border border-forest/10 bg-card shadow-soft">
                {suggestions.map((s, i) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setActive(i)}
                      onClick={() => {
                        addChips([chipFromSuggestion(s)]);
                        setInput('');
                        setOpen(false);
                        setActive(-1);
                        setSubmitted(true);
                      }}
                      className={`flex w-full cursor-pointer items-center gap-2 px-4 py-2.5 text-left text-sm ${
                        i === active ? 'bg-tint' : 'bg-card'
                      } hover:bg-tint`}
                    >
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${s.isVeg ? 'bg-veg' : 'bg-terracotta'}`}
                        aria-hidden
                      />
                      <span className="truncate text-ink-deep">{s.name}</span>
                      {s.isStaple && (
                        <span className="ml-auto text-[10px] font-semibold uppercase tracking-wide text-muted-grey">
                          staple
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <p className="mt-3 text-sm text-muted-grey">Add everything you have on hand.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button onClick={() => setSubmitted(true)} disabled={chips.length === 0}>
            Find recipes
          </Button>
          <Button variant="ghost" onClick={clearAll} disabled={chips.length === 0 && !hasAnyFilter}>
            Clear all
          </Button>
        </div>
      </div>

      {/* Filter bar (DESIGN §5.2) */}
      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-grey">Max time</span>
          {MAX_TIMES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setMaxTime(maxTime === t ? null : t)}
              className={`cursor-pointer rounded-full border px-3 py-1 text-sm transition-colors ${
                maxTime === t
                  ? 'border-forest-deep bg-forest-deep text-white'
                  : 'border-forest/10 bg-card text-ink-deep hover:border-forest-deep'
              }`}
            >
              ≤ {t}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-grey">Diet</span>
          {(
            [
              { value: null, label: 'All' },
              { value: true, label: 'Veg' },
              { value: false, label: 'Non-veg' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => setVeg(veg === opt.value ? null : opt.value)}
              className={`cursor-pointer rounded-full border px-3 py-1 text-sm transition-colors ${
                veg === opt.value
                  ? 'border-forest-deep bg-forest-deep text-white'
                  : 'border-forest/10 bg-card text-ink-deep hover:border-forest-deep'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-grey">
          Cuisine
          <select
            value={cuisine}
            onChange={(e) => setCuisine(e.target.value)}
            className="h-9 cursor-pointer rounded-full border border-forest/10 bg-card px-3 text-sm font-normal normal-case text-ink-deep outline-none focus:border-accent-green"
          >
            <option value="">Any</option>
            {(catalog.data?.cuisines ?? []).map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-grey">
          Category
          <select
            value={category}
            onChange={(e) => setUserCategory(e.target.value)}
            className="h-9 cursor-pointer rounded-full border border-forest/10 bg-card px-3 text-sm font-normal normal-case text-ink-deep outline-none focus:border-accent-green"
          >
            <option value="">Any</option>
            {(catalog.data?.categories ?? []).map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {activeFilters.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {activeFilters.map((f) => (
            <span
              key={f.key}
              className="flex items-center gap-1.5 rounded-full bg-forest px-3 py-1 text-xs font-medium text-cream"
            >
              {f.label}
              <button
                type="button"
                aria-label={`Remove filter ${f.label}`}
                onClick={f.onClear}
                className="cursor-pointer rounded-full p-0.5 hover:bg-cream/20"
              >
                <X className="h-3 w-3" aria-hidden />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Results */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-grey" aria-live="polite">
          {countLabel}
        </p>
        {kitchenActive && (
          <label className="flex items-center gap-2 text-sm text-muted-grey">
            Sort
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as 'match' | 'time' | 'rating')}
              className="h-9 cursor-pointer rounded-full border border-forest/10 bg-card px-3 text-sm text-ink-deep outline-none focus:border-accent-green"
            >
              <option value="match">Best match</option>
              <option value="time">Time</option>
              <option value="rating">Rating</option>
            </select>
          </label>
        )}
      </div>

      {loading ? (
        <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <RecipeCardSkeleton key={i} />
          ))}
        </div>
      ) : cards.length === 0 ? (
        <div className="mt-6">
          {kitchenActive ? (
            <EmptyState
              icon={<Salad className="h-12 w-12" />}
              title="Your kitchen is empty of matches"
              description="Try removing a filter or adding more ingredients."
            />
          ) : (
            <EmptyState
              icon={<Search className="h-12 w-12" />}
              title="No recipes found"
              description={
                textQ
                  ? `Nothing matched “${textQ}”. Try a different word or another filter.`
                  : 'Try removing a filter or a different search.'
              }
            />
          )}
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {cards.map((card) => (
            <RecipeCard key={card.id} recipe={card} />
          ))}
        </div>
      )}
      </div>
    </>
  );
}
