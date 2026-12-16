import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  RefreshCw,
  Search as SearchIcon,
  ShoppingBasket,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import axios from 'axios';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { getErrorMessage } from '../../lib/api';
import { listFavorites } from '../../lib/social';
import { textSearch, type RecipeSummary } from '../../lib/recipes';
import {
  addDays,
  addGroceryItem,
  deletePlanEntry,
  fetchGroceryList,
  fetchPlanHistory,
  fetchWeekPlan,
  formatDay,
  formatWeekRange,
  generateGroceryList,
  isToday,
  MEAL_SLOTS,
  mondayOfToday,
  removeGroceryItem,
  setGroceryItemChecked,
  setPlanEntryCompleted,
  upsertPlanEntry,
  type GroceryItem,
  type MealSlot,
  type PlanEntry,
} from '../../lib/planner';

const SLOT_LABEL: Record<MealSlot, string> = {
  BREAKFAST: 'Breakfast',
  LUNCH: 'Lunch',
  DINNER: 'Dinner',
};

function slotTitle(slot: MealSlot): string {
  return SLOT_LABEL[slot];
}

// ------------------------------------------------------------------ picker
interface RecipePickerProps {
  open: boolean;
  title: string;
  onClose: () => void;
  onPick: (recipe: RecipeSummary) => void;
}

/** DESIGN §5.5 — recipe picker: search + favorites tabs, click to add. */
function RecipePicker({ open, title, onClose, onPick }: RecipePickerProps) {
  const [tab, setTab] = useState<'search' | 'favorites'>('search');
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setDebounced(q.trim()), 250);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [q]);

  const searchQuery = useQuery({
    queryKey: ['picker-search', debounced],
    queryFn: () => textSearch({ q: debounced || undefined, limit: 8 }),
    enabled: open && tab === 'search',
    staleTime: 30_000,
  });

  const favQuery = useQuery({
    queryKey: ['picker-favorites'],
    queryFn: () => listFavorites(),
    enabled: open && tab === 'favorites',
    staleTime: 60_000,
  });

  const results = tab === 'search' ? searchQuery.data?.items ?? [] : favQuery.data?.items ?? [];
  const loading = tab === 'search' ? searchQuery.isLoading : favQuery.isLoading;

  return (
    <Modal open={open} title={title} onClose={onClose}>
      <div className="flex gap-2">
        {(['search', 'favorites'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`cursor-pointer rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
              tab === t ? 'bg-forest-deep text-white' : 'text-muted-grey hover:bg-tint hover:text-ink-deep'
            }`}
          >
            {t === 'search' ? 'Search' : 'Favorites'}
          </button>
        ))}
      </div>

      {tab === 'search' && (
        <div className="relative mt-4">
          <SearchIcon
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-grey"
            aria-hidden
          />
          <input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search recipes…"
            autoFocus
            className="w-full rounded-full border border-forest/10 bg-card py-2.5 pl-10 pr-4 text-sm text-ink-deep outline-none transition-colors placeholder:text-muted-grey focus:border-accent-green"
          />
        </div>
      )}

      <div className="mt-4 max-h-[45vh] space-y-1 overflow-y-auto">
        {loading && <p className="py-6 text-center text-sm text-muted-grey">Loading…</p>}
        {!loading && results.length === 0 && (
          <p className="py-6 text-center text-sm text-muted-grey">
            {tab === 'search' ? 'No recipes found.' : 'No favorites yet — tap the heart on a recipe.'}
          </p>
        )}
        {!loading &&
          results.map((recipe) => (
            <button
              key={recipe.id}
              type="button"
              onClick={() => onPick(recipe)}
              className="flex w-full cursor-pointer items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-tint"
            >
              {recipe.coverImageUrl ? (
                <img
                  src={recipe.coverImageUrl}
                  alt=""
                  className="h-10 w-10 shrink-0 rounded-lg object-cover"
                />
              ) : (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-tint text-muted-grey">
                  <Utensils className="h-4 w-4" aria-hidden />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink-deep">{recipe.title}</span>
                <span className="block text-xs text-muted-grey">
                  {recipe.category.name} · {recipe.prepTimeMin + recipe.cookTimeMin} min ·{' '}
                  {recipe.servings} servings
                </span>
              </span>
            </button>
          ))}
      </div>
    </Modal>
  );
}

// -------------------------------------------------------------------- cell
interface CellHandlers {
  onAdd: (date: string, slot: MealSlot) => void;
  onToggle: (entry: PlanEntry) => void;
  onRemove: (entry: PlanEntry) => void;
  onServings: (entry: PlanEntry, next: number) => void;
}

function CellContent({
  date,
  slot,
  entry,
  handlers,
}: {
  date: string;
  slot: MealSlot;
  entry?: PlanEntry;
  handlers: CellHandlers;
}) {
  if (!entry) {
    return (
      <button
        type="button"
        onClick={() => handlers.onAdd(date, slot)}
        aria-label={`Add ${slotTitle(slot)} on ${formatDay(date)}`}
        className="flex min-h-[92px] w-full cursor-pointer items-center justify-center gap-1 rounded-xl border border-dashed border-forest/10 text-sm text-muted-grey transition-colors hover:border-forest-deep hover:bg-tint hover:text-forest-deep"
      >
        <Plus className="h-4 w-4" aria-hidden /> Add
      </button>
    );
  }

  return (
    <div
      className={`group relative min-h-[92px] rounded-xl border p-2 transition-colors ${
        entry.completed
          ? 'border-forest/40 bg-forest/5'
          : 'border-forest/10 bg-card hover:border-forest-deep/40'
      }`}
    >
      <div className="flex gap-2">
        {entry.recipe.coverImageUrl ? (
          <img
            src={entry.recipe.coverImageUrl}
            alt=""
            className={`h-12 w-12 shrink-0 rounded-lg object-cover ${entry.completed ? 'opacity-60' : ''}`}
          />
        ) : (
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-tint text-muted-grey">
            <Utensils className="h-5 w-5" aria-hidden />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p
            className={`truncate text-sm font-medium leading-tight ${
              entry.completed ? 'text-muted-grey line-through' : 'text-ink-deep'
            }`}
            title={entry.recipe.title}
          >
            {entry.recipe.title}
          </p>
          <div className="mt-1.5 inline-flex items-center gap-0.5 rounded-full bg-tint px-1.5 py-0.5 text-xs font-semibold text-forest-deep">
            <button
              type="button"
              aria-label={`Decrease servings for ${entry.recipe.title}`}
              disabled={entry.servings <= 1}
              onClick={() => handlers.onServings(entry, entry.servings - 1)}
              className="cursor-pointer rounded-full p-0.5 transition-colors hover:bg-forest/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Minus className="h-3 w-3" aria-hidden />
            </button>
            <span className="px-0.5 tabular-nums">×{entry.servings}</span>
            <button
              type="button"
              aria-label={`Increase servings for ${entry.recipe.title}`}
              disabled={entry.servings >= 20}
              onClick={() => handlers.onServings(entry, entry.servings + 1)}
              className="cursor-pointer rounded-full p-0.5 transition-colors hover:bg-forest/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-3 w-3" aria-hidden />
            </button>
          </div>
        </div>
      </div>

      <div className="absolute right-1.5 top-1.5 flex gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
        <button
          type="button"
          aria-label={entry.completed ? 'Mark as not cooked' : 'Mark as cooked'}
          onClick={() => handlers.onToggle(entry)}
          className={`cursor-pointer rounded-full p-1 transition-colors ${
            entry.completed
              ? 'bg-forest-deep text-white hover:bg-forest-night'
              : 'bg-card text-muted-grey hover:bg-forest-deep hover:text-white'
          }`}
        >
          <Check className="h-3.5 w-3.5" aria-hidden />
        </button>
        <button
          type="button"
          aria-label={`Replace ${slotTitle(slot)} meal`}
          onClick={() => handlers.onAdd(date, slot)}
          className="cursor-pointer rounded-full bg-card p-1 text-muted-grey transition-colors hover:bg-tint hover:text-ink-deep"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden />
        </button>
        <button
          type="button"
          aria-label={`Remove ${slotTitle(slot)} meal`}
          onClick={() => handlers.onRemove(entry)}
          className="cursor-pointer rounded-full bg-card p-1 text-muted-grey transition-colors hover:bg-sand hover:text-ink-deep"
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>

      {entry.completed && (
        <Check className="absolute bottom-1.5 right-1.5 h-4 w-4 text-forest-deep" aria-hidden />
      )}
    </div>
  );
}

// --------------------------------------------------------------- grocery
interface GroceryPanelProps {
  weekStart: string;
  items?: GroceryItem[];
  loading: boolean;
  missing: boolean;
  canGenerate: boolean;
  generating: boolean;
  onGenerate: () => void;
  onCheck: (item: GroceryItem, checked: boolean) => void;
  onRemove: (item: GroceryItem) => void;
  onAdd: (input: { name: string; quantity?: number; unit?: string }) => void;
  adding: boolean;
  addError: string;
}

function GroceryPanel({
  weekStart,
  items,
  loading,
  missing,
  canGenerate,
  generating,
  onGenerate,
  onCheck,
  onRemove,
  onAdd,
  adding,
  addError,
}: GroceryPanelProps) {
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const qty = quantity.trim() === '' ? undefined : Number(quantity);
    if (qty !== undefined && !Number.isFinite(qty)) return;
    onAdd({ name: trimmed, quantity: qty, unit: unit.trim() || undefined });
    setName('');
    setQuantity('');
    setUnit('');
    setAddOpen(false);
  }

  const total = items?.length ?? 0;
  const done = items?.filter((item) => item.checked).length ?? 0;
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);

  return (
    <aside className="self-start rounded-panel border border-forest/10 bg-card p-5 shadow-soft lg:sticky lg:top-20">
      <div className="flex items-center gap-2">
        <ShoppingBasket className="h-5 w-5 text-accent-green" aria-hidden />
        <h2 className="font-heading text-lg font-semibold text-ink-deep">Grocery list</h2>
        <span className="ml-auto rounded-full bg-tint px-2 py-0.5 text-xs font-bold tabular-nums text-forest-deep">
          {done}/{total}
        </span>
      </div>

      {total > 0 && (
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-tint" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <div
            className="h-full rounded-full bg-accent-green transition-all duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
      )}

      {loading && <p className="mt-4 text-sm text-muted-grey">Loading…</p>}

      {!loading && missing && (
        <div className="mt-4 rounded-xl border border-dashed border-forest/10 px-4 py-6 text-center">
          <p className="text-sm text-muted-grey">
            No list for {formatWeekRange(weekStart)} yet — build it from this week&rsquo;s plan.
          </p>
          <Button
            size="sm"
            className="mt-3"
            disabled={!canGenerate}
            loading={generating}
            onClick={onGenerate}
          >
            Generate list
          </Button>
        </div>
      )}

      {!loading && !missing && items && (
        <>
          <ul className="mt-3 max-h-[55vh] space-y-1 overflow-y-auto pr-1">
            {items.length === 0 && (
              <li className="py-4 text-center text-sm text-muted-grey">
                Empty list — add an item or regenerate from the plan.
              </li>
            )}
            {items.map((item) => (
              <li key={item.id} className="group flex items-start gap-2 rounded-lg px-1 py-1.5 hover:bg-tint/60">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={item.checked}
                  aria-label={`Mark ${item.name} as ${item.checked ? 'not bought' : 'bought'}`}
                  onClick={() => onCheck(item, !item.checked)}
                  className={`mt-0.5 flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                    item.checked
                      ? 'border-forest-deep bg-forest-deep text-white'
                      : 'border-forest/10 bg-card hover:border-forest-deep'
                  }`}
                >
                  {item.checked && <Check className="h-3 w-3" aria-hidden />}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm leading-snug ${item.checked ? 'text-muted-grey line-through' : 'text-ink-deep'}`}>
                    {item.quantity !== null && (
                      <span className="font-bold tabular-nums">
                        {item.quantity} {item.unit ?? ''}
                        {item.quantity !== null && ' '}
                      </span>
                    )}
                    {item.quantity === null && item.unit && (
                      <span className="font-bold">{item.unit} </span>
                    )}
                    {item.name}
                  </p>
                  {item.origins.length > 0 && !item.checked && (
                    <p className="truncate text-xs text-muted-grey" title={item.origins.map((o) => o.title).join(', ')}>
                      from {item.origins.map((o) => o.title).join(', ')}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${item.name}`}
                  onClick={() => onRemove(item)}
                  className="mt-0.5 cursor-pointer rounded p-1 text-muted-grey opacity-0 transition-opacity hover:text-ink-deep focus-visible:opacity-100 group-hover:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>

          {addOpen ? (
            <form onSubmit={submit} className="mt-3 space-y-2 border-t border-forest/10 pt-3">
              {addError && <p className="text-xs text-terracotta-dark">{addError}</p>}
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Item name"
                autoFocus
                maxLength={60}
                className="w-full rounded-full border border-forest/10 px-3.5 py-2 text-sm outline-none focus:border-accent-green"
              />
              <div className="flex gap-2">
                <input
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  placeholder="Qty"
                  inputMode="decimal"
                  className="w-20 rounded-full border border-forest/10 px-3 py-2 text-sm outline-none focus:border-accent-green"
                />
                <input
                  value={unit}
                  onChange={(event) => setUnit(event.target.value)}
                  placeholder="Unit"
                  maxLength={20}
                  className="w-24 rounded-full border border-forest/10 px-3 py-2 text-sm outline-none focus:border-accent-green"
                />
                <Button type="submit" size="sm" variant="primary" className="flex-1" loading={adding}>
                  Add
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setAddOpen(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="mt-3 w-full cursor-pointer rounded-full border border-dashed border-forest/10 py-2 text-sm font-semibold text-muted-grey transition-colors hover:border-forest-deep hover:text-forest-deep"
            >
              + Add item
            </button>
          )}
        </>
      )}
    </aside>
  );
}

// ------------------------------------------------------------------ page
export function PlannerPage() {
  const [weekStart, setWeekStart] = useState(mondayOfToday);
  const [picker, setPicker] = useState<{ date: string; slot: MealSlot } | null>(null);
  const [actionError, setActionError] = useState('');
  const queryClient = useQueryClient();

  const planQuery = useQuery({
    queryKey: ['plan', weekStart],
    queryFn: () => fetchWeekPlan(weekStart),
    placeholderData: keepPreviousData,
  });

  const historyQuery = useQuery({
    queryKey: ['plan-history'],
    queryFn: fetchPlanHistory,
    staleTime: 60_000,
  });

  const groceryQuery = useQuery({
    queryKey: ['grocery', weekStart],
    queryFn: () => fetchGroceryList(weekStart),
    placeholderData: keepPreviousData,
    retry: false,
  });

  const groceryMissing = Boolean(
    axios.isAxiosError(groceryQuery.error) && groceryQuery.error.response?.status === 404,
  );

  const plan = planQuery.data;
  const entries = plan?.entries ?? [];
  const completedCount = entries.filter((entry) => entry.completed).length;

  const days = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  const cellKey = (date: string, slot: MealSlot) => `${date}|${slot}`;
  const entryAt = new Map(entries.map((entry) => [cellKey(entry.date, entry.slot), entry]));

  function fail(err: unknown) {
    setActionError(getErrorMessage(err));
  }

  function invalidatePlan() {
    queryClient.invalidateQueries({ queryKey: ['plan', weekStart] });
    queryClient.invalidateQueries({ queryKey: ['plan-history'] });
  }

  function invalidateGrocery() {
    queryClient.invalidateQueries({ queryKey: ['grocery', weekStart] });
  }

  const upsertMut = useMutation({
    mutationFn: (input: { date: string; slot: MealSlot; recipeId: string; servings: number }) => {
      if (!plan) throw new Error('Plan not loaded');
      return upsertPlanEntry(plan.id, input);
    },
    onSuccess: () => {
      setActionError('');
      setPicker(null);
      invalidatePlan();
    },
    onError: fail,
  });

  const toggleMut = useMutation({
    mutationFn: (input: { date: string; slot: MealSlot; completed: boolean }) => {
      if (!plan) throw new Error('Plan not loaded');
      return setPlanEntryCompleted(plan.id, input);
    },
    onSuccess: invalidatePlan,
    onError: fail,
  });

  const removeMut = useMutation({
    mutationFn: (input: { date: string; slot: MealSlot }) => {
      if (!plan) throw new Error('Plan not loaded');
      return deletePlanEntry(plan.id, input.date, input.slot);
    },
    onSuccess: invalidatePlan,
    onError: fail,
  });

  const generateMut = useMutation({
    mutationFn: () => {
      if (!plan) throw new Error('Plan not loaded');
      return generateGroceryList(plan.id);
    },
    onSuccess: invalidateGrocery,
    onError: fail,
  });

  const checkMut = useMutation({
    mutationFn: (input: { id: string; checked: boolean }) => setGroceryItemChecked(input.id, input.checked),
    onSuccess: invalidateGrocery,
    onError: fail,
  });

  const removeItemMut = useMutation({
    mutationFn: (id: string) => removeGroceryItem(id),
    onSuccess: invalidateGrocery,
    onError: fail,
  });

  const addItemMut = useMutation({
    mutationFn: (input: { name: string; quantity?: number; unit?: string }) => {
      if (!groceryQuery.data) throw new Error('No grocery list');
      return addGroceryItem(groceryQuery.data.id, input);
    },
    onSuccess: invalidateGrocery,
    onError: fail,
  });

  const handlers: CellHandlers = {
    onAdd: (date, slot) => setPicker({ date, slot }),
    onToggle: (entry) =>
      toggleMut.mutate({ date: entry.date, slot: entry.slot, completed: !entry.completed }),
    onRemove: (entry) => removeMut.mutate({ date: entry.date, slot: entry.slot }),
    onServings: (entry, next) =>
      upsertMut.mutate({
        date: entry.date,
        slot: entry.slot,
        recipeId: entry.recipeId,
        servings: Math.min(20, Math.max(1, next)),
      }),
  };

  function handleGenerate() {
    if (groceryQuery.data && !groceryQuery.isError) {
      if (
        !window.confirm('Regenerate the grocery list from this plan? Manual items will be kept.')
      ) {
        return;
      }
    }
    generateMut.mutate();
  }

  const pickerEntry = picker ? entryAt.get(cellKey(picker.date, picker.slot)) : undefined;
  const pickerTitle = picker
    ? `${pickerEntry ? 'Replace' : 'Add to'} ${formatDay(picker.date)} · ${slotTitle(picker.slot)}`
    : '';

  const otherWeeks = (historyQuery.data?.items ?? []).filter((w) => w.weekStart !== weekStart);
  const todayInWeek = days.find(isToday);

  return (
    <>
      <PageHeader
        eyebrow="Meal planner"
        title={
          <>
            Plan your week, <span className="italic text-accent-green">skip the stress</span>
          </>
        }
        description="Slot recipes into breakfast, lunch and dinner — the grocery list builds itself from your plan."
        crumbs={[{ label: 'Weekly planner' }]}
      />
      <div className="container-page section">
      <div className="flex flex-wrap items-end justify-between gap-4">
        {otherWeeks.length > 0 && (
          <label className="flex items-center gap-2 text-sm text-muted-grey">
            <span className="whitespace-nowrap">Recent plans</span>
            <select
              value={weekStart}
              onChange={(event) => setWeekStart(event.target.value)}
              className="cursor-pointer rounded-full border border-forest/10 bg-card px-3 py-1.5 text-sm text-ink-deep outline-none focus:border-accent-green"
            >
              {[{ weekStart, entryCount: entries.length, completedCount }, ...otherWeeks].map(
                (week) => (
                  <option key={week.weekStart} value={week.weekStart}>
                    {formatWeekRange(week.weekStart)} ({week.completedCount}/{week.entryCount})
                  </option>
                ),
              )}
            </select>
          </label>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-full border border-forest/10 bg-card px-1.5 py-1">
          <button
            type="button"
            aria-label="Previous week"
            onClick={() => setWeekStart(addDays(weekStart, -7))}
            className="cursor-pointer rounded-full p-1.5 text-ink-deep transition-colors hover:bg-tint"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
          <span className="min-w-[9.5rem] text-center font-heading text-base font-semibold text-ink-deep">
            {formatWeekRange(weekStart)}
          </span>
          <button
            type="button"
            aria-label="Next week"
            onClick={() => setWeekStart(addDays(weekStart, 7))}
            className="cursor-pointer rounded-full p-1.5 text-ink-deep transition-colors hover:bg-tint"
          >
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
        </div>
        {weekStart !== mondayOfToday() && (
          <Button variant="ghost" size="sm" onClick={() => setWeekStart(mondayOfToday())}>
            This week
          </Button>
        )}
        <Button
          className="ml-auto"
          disabled={!plan || entries.length === 0}
          loading={generateMut.isPending}
          onClick={handleGenerate}
        >
          Generate grocery list
        </Button>
      </div>

      {actionError && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-terracotta/40 bg-terracotta/10 px-4 py-2 text-sm text-terracotta-dark"
        >
          {actionError}
        </p>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          {planQuery.isLoading && (
            <div className="grid grid-cols-3 gap-3 lg:grid-cols-7">
              {Array.from({ length: 7 }, (_, i) => (
                <div key={i} className="h-32 animate-pulse rounded-xl bg-tint" />
              ))}
            </div>
          )}

          {!planQuery.isLoading && plan && entries.length === 0 && (
            <EmptyState
              icon={<Utensils className="h-12 w-12" />}
              title="Plan your first meal"
              description={`Pick recipes for ${formatWeekRange(weekStart)} and the grocery list builds itself.`}
              actionLabel="Add a meal"
              onAction={() =>
                setPicker({ date: todayInWeek ?? weekStart, slot: 'LUNCH' })
              }
            />
          )}

          {!planQuery.isLoading && plan && entries.length > 0 && (
            <>
              {/* Desktop — DESIGN §5.5 7×3 grid */}
              <div className="hidden lg:grid lg:grid-cols-[5.5rem_repeat(7,minmax(0,1fr))] lg:gap-2">
                <div />
                {days.map((day) => (
                  <div key={day} className="pb-1 text-center">
                    <p
                      className={`font-heading text-sm font-semibold ${
                        isToday(day) ? 'text-accent-green' : 'text-ink-deep'
                      }`}
                    >
                      {formatDay(day)}
                    </p>
                    {isToday(day) && (
                      <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-widest text-accent-green">
                        Today
                      </span>
                    )}
                  </div>
                ))}
                {MEAL_SLOTS.map((slot) => (
                  <div key={slot} className="contents">
                    <div className="flex items-center pr-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-grey">
                      {slotTitle(slot)}
                    </div>
                    {days.map((day) => (
                      <CellContent
                        key={cellKey(day, slot)}
                        date={day}
                        slot={slot}
                        entry={entryAt.get(cellKey(day, slot))}
                        handlers={handlers}
                      />
                    ))}
                  </div>
                ))}
              </div>

              {/* Mobile — stacked day cards */}
              <div className="space-y-4 lg:hidden">
                {days.map((day) => (
                  <div key={day} className="rounded-panel border border-forest/10 bg-card p-4">
                    <div className="mb-3 flex items-baseline gap-2">
                      <h3
                        className={`font-heading text-base font-semibold ${
                          isToday(day) ? 'text-accent-green' : 'text-ink-deep'
                        }`}
                      >
                        {formatDay(day)}
                      </h3>
                      {isToday(day) && (
                        <span className="text-[10px] font-bold uppercase tracking-widest text-accent-green">
                          Today
                        </span>
                      )}
                    </div>
                    <div className="space-y-2">
                      {MEAL_SLOTS.map((slot) => (
                        <div key={slot} className="flex items-start gap-2">
                          <span className="w-16 shrink-0 pt-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-grey">
                            {slotTitle(slot)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <CellContent
                              date={day}
                              slot={slot}
                              entry={entryAt.get(cellKey(day, slot))}
                              handlers={handlers}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <GroceryPanel
          weekStart={weekStart}
          items={groceryQuery.data?.items}
          loading={groceryQuery.isLoading}
          missing={groceryMissing || (!groceryQuery.isLoading && !groceryQuery.data)}
          canGenerate={Boolean(plan) && entries.length > 0}
          generating={generateMut.isPending}
          onGenerate={handleGenerate}
          onCheck={(item, checked) => checkMut.mutate({ id: item.id, checked })}
          onRemove={(item) => removeItemMut.mutate(item.id)}
          onAdd={(input) => addItemMut.mutate(input)}
          adding={addItemMut.isPending}
          addError={addItemMut.isError ? getErrorMessage(addItemMut.error) : ''}
        />
      </div>

      <RecipePicker
        key={picker ? `${picker.date}|${picker.slot}` : 'closed'}
        open={picker !== null}
        title={pickerTitle}
        onClose={() => setPicker(null)}
        onPick={(recipe) => {
          if (!picker) return;
          upsertMut.mutate({
            date: picker.date,
            slot: picker.slot,
            recipeId: recipe.id,
            servings: pickerEntry?.servings ?? recipe.servings,
          });
        }}
      />
      </div>
    </>
  );
}
