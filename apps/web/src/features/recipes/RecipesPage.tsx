import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { RecipeCard } from '../../components/ui/RecipeCard';
import { Reveal } from '../../components/ui/Reveal';
import { RecipeCardSkeleton } from '../../components/ui/Skeleton';
import { fetchCatalog, fetchRecipes, textSearch, toCardData } from '../../lib/recipes';

const LIMIT = 12;
const MAX_TIMES = [15, 30, 60] as const;
type Sort = 'newest' | 'popular' | 'rating';

const selectCls =
  'h-10 cursor-pointer rounded-full border border-forest/15 bg-card px-4 text-sm font-medium text-ink-deep outline-none transition-colors focus:border-accent-green';

const pillCls = (active: boolean) =>
  `cursor-pointer rounded-full border px-4 py-1.5 text-sm font-medium transition-all duration-150 ${
    active
      ? 'border-forest-deep bg-forest-deep text-white'
      : 'border-forest/15 bg-card text-ink-deep hover:border-forest-deep/40'
  }`;

export function RecipesPage() {
  const [params, setParams] = useSearchParams();

  const q = params.get('q')?.trim() ?? '';
  const category = params.get('category') ?? '';
  const cuisine = params.get('cuisine') ?? '';
  const vegParam = params.get('veg');
  const veg = vegParam === null ? null : vegParam === '1';
  const maxTime = Number(params.get('maxTime')) || null;
  const sort = (params.get('sort') as Sort | null) ?? 'newest';
  const page = Math.max(1, Number(params.get('page')) || 1);

  const hasFilters = Boolean(q || category || cuisine || veg !== null || maxTime);

  const [qInput, setQInput] = useState(q);

  function update(patch: Record<string, string | null>, resetPage = true) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === '') next.delete(key);
      else next.set(key, value);
    }
    if (resetPage) next.delete('page');
    setParams(next);
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    update({ q: qInput.trim() || null });
  }

  function goToPage(nextPage: number) {
    update({ page: String(nextPage) }, false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const catalog = useQuery({
    queryKey: ['catalog'],
    queryFn: fetchCatalog,
    staleTime: 5 * 60_000,
  });

  const filters = {
    ...(q ? { q } : {}),
    ...(category ? { category } : {}),
    ...(cuisine ? { cuisine } : {}),
    ...(veg !== null ? { veg } : {}),
    ...(maxTime ? { maxTotalTime: maxTime } : {}),
  };

  const listQuery = useQuery({
    queryKey: hasFilters ? ['search-list', filters, page] : ['recipes-list', sort, page],
    queryFn: () =>
      hasFilters
        ? textSearch({ ...filters, page, limit: LIMIT })
        : fetchRecipes({ sort, page, limit: LIMIT }),
  });

  const items = listQuery.data?.items ?? [];
  const meta = listQuery.data?.meta;
  const loading = listQuery.isPending;

  const categoryLabel =
    catalog.data?.categories.find((c) => c.slug === category)?.name ?? category;
  const cuisineLabel = catalog.data?.cuisines.find((c) => c.slug === cuisine)?.name ?? cuisine;

  const chips: { key: string; label: string; onRemove: () => void }[] = [];
  if (q) chips.push({ key: 'q', label: `“${q}”`, onRemove: () => update({ q: null }) });
  if (category)
    chips.push({
      key: 'category',
      label: categoryLabel,
      onRemove: () => update({ category: null }),
    });
  if (cuisine)
    chips.push({ key: 'cuisine', label: cuisineLabel, onRemove: () => update({ cuisine: null }) });
  if (veg !== null)
    chips.push({
      key: 'veg',
      label: veg ? 'Vegetarian' : 'Non-veg',
      onRemove: () => update({ veg: null }),
    });
  if (maxTime)
    chips.push({
      key: 'maxTime',
      label: `≤ ${maxTime} min`,
      onRemove: () => update({ maxTime: null }),
    });

  const countLabel = loading
    ? 'Loading recipes…'
    : meta
      ? `${meta.total} recipe${meta.total === 1 ? '' : 's'}${categoryLabel ? ` in ${categoryLabel}` : ''}`
      : '';

  return (
    <>
      <PageHeader
        eyebrow="All recipes"
        title={
          <>
            Every recipe, <span className="italic text-accent-green">one place</span>
          </>
        }
        description="Browse the whole community cookbook — filter by meal, cuisine, diet, or how much time you've got today."
        crumbs={[{ label: 'Recipes' }]}
      />

      <div className="container-page section">
        {/* Toolbar */}
        <Reveal className="rounded-card border border-forest/10 bg-card p-5 shadow-soft">
          <form onSubmit={handleSearch} role="search">
            <div className="flex h-12 items-center gap-3 rounded-full border border-forest/10 bg-cream-warm px-5 transition-all focus-within:border-accent-green focus-within:ring-2 focus-within:ring-accent-green/15">
              <Search className="h-5 w-5 shrink-0 text-forest-deep" aria-hidden />
              <input
                value={qInput}
                onChange={(e) => setQInput(e.target.value)}
                placeholder="Search by title or ingredient…"
                aria-label="Search recipes"
                className="h-full w-full min-w-0 bg-transparent text-sm text-ink-deep placeholder:text-muted-grey focus:outline-none"
              />
              <button
                type="submit"
                className="shrink-0 cursor-pointer rounded-full bg-forest-deep px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-forest-night"
              >
                Search
              </button>
            </div>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
            <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">
              Category
              <select
                value={category}
                onChange={(e) => update({ category: e.target.value || null })}
                className={selectCls}
              >
                <option value="">All meals</option>
                {(catalog.data?.categories ?? []).map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">
              Cuisine
              <select
                value={cuisine}
                onChange={(e) => update({ cuisine: e.target.value || null })}
                className={selectCls}
              >
                <option value="">Any</option>
                {(catalog.data?.cuisines ?? []).map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">
                Diet
              </span>
              {(
                [
                  { value: null, label: 'All' },
                  { value: '1', label: 'Veg' },
                  { value: '0', label: 'Non-veg' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => update({ veg: opt.value })}
                  className={pillCls(opt.value === null ? veg === null : veg === (opt.value === '1'))}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">
                Time
              </span>
              <button
                type="button"
                onClick={() => update({ maxTime: null })}
                className={pillCls(maxTime === null)}
              >
                Any
              </button>
              {MAX_TIMES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => update({ maxTime: String(t) })}
                  className={pillCls(maxTime === t)}
                >
                  ≤ {t}
                </button>
              ))}
            </div>

            {!hasFilters && (
              <label className="ml-auto flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">
                Sort
                <select
                  value={sort}
                  onChange={(e) => update({ sort: e.target.value })}
                  className={selectCls}
                >
                  <option value="newest">Newest</option>
                  <option value="popular">Most cooked</option>
                  <option value="rating">Top rated</option>
                </select>
              </label>
            )}
          </div>
        </Reveal>

        {/* Active filters */}
        {chips.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {chips.map((chip) => (
              <Chip key={chip.key} variant="solid" onRemove={chip.onRemove}>
                {chip.label}
              </Chip>
            ))}
            <button
              type="button"
              onClick={() => setParams(new URLSearchParams())}
              className="cursor-pointer px-2 text-sm font-semibold text-accent-green underline-offset-4 hover:underline"
            >
              Clear all
            </button>
          </div>
        )}

        {/* Count */}
        <p className="mt-6 text-sm text-muted-grey" aria-live="polite">
          {countLabel}
        </p>

        {/* Results */}
        {loading ? (
          <div className="mt-4 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => (
              <RecipeCardSkeleton key={i} />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={<Search className="h-12 w-12" />}
              title="No recipes found"
              description={
                hasFilters
                  ? 'Nothing matches these filters — try widening your search.'
                  : 'The cookbook is empty so far. Be the first to share a recipe!'
              }
            />
            {hasFilters && (
              <div className="mt-4 flex justify-center">
                <Button variant="outline" onClick={() => setParams(new URLSearchParams())}>
                  Clear all filters
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((recipe) => (
              <RecipeCard key={recipe.id} recipe={toCardData(recipe)} />
            ))}
          </div>
        )}

        <Pagination
          page={meta?.page ?? page}
          totalPages={meta?.totalPages ?? 1}
          onPageChange={goToPage}
        />
      </div>
    </>
  );
}
