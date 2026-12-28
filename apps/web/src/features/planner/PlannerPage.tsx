import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Apple,
  Bean,
  Calendar,
  Carrot,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cookie,
  Copy,
  Download,
  Dumbbell,
  FileText,
  Flame,
  Leaf,
  Milk,
  MoreHorizontal,
  Moon,
  Package,
  Plus,
  Printer,
  RefreshCw,
  Search as SearchIcon,
  ShoppingBasket,
  Sparkles,
  Sun,
  Table,
  Trash2,
  Utensils,
  UtensilsCrossed,
  Wheat,
  type LucideIcon,
} from 'lucide-react';
import { Fragment, useEffect, useRef, useState, type FormEvent } from 'react';
import axios from 'axios';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { Modal } from '../../components/ui/Modal';
import { getErrorMessage } from '../../lib/api';
import { listFavorites } from '../../lib/social';
import { textSearch, type RecipeSummary } from '../../lib/recipes';
import {
  addDays,
  addGroceryItem,
  dayName,
  dayNumber,
  deletePlanEntry,
  fetchGroceryList,
  fetchWeekPlan,
  formatDay,
  formatGroceryItem,
  formatWeekRange,
  formatWeekRangeFull,
  generateGroceryList,
  groupGroceryItems,
  groceryGroup,
  isToday,
  MEAL_SLOTS,
  mondayOfToday,
  removeGroceryItem,
  setGroceryItemChecked,
  setPlanEntryCompleted,
  SLOT_CATEGORY,
  sumNutrition,
  todayPillLabel,
  upsertPlanEntry,
  type GroceryGroup,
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

/** DESIGN §5.5 — meal-row label tile (static classes so Tailwind sees them). */
const SLOT_TILE: Record<MealSlot, { label: string; tagline: string; icon: LucideIcon; tileCls: string }> = {
  BREAKFAST: { label: 'Breakfast', tagline: 'Start fresh', icon: Sun, tileCls: 'bg-[#FFF4CC]' },
  LUNCH: { label: 'Lunch', tagline: 'Refuel well', icon: UtensilsCrossed, tileCls: 'bg-[#E3EDD3]' },
  DINNER: { label: 'Dinner', tagline: 'End right', icon: Moon, tileCls: 'bg-[#FDE9DA]' },
};

function MealLabelTile({ slot }: { slot: MealSlot }) {
  const tile = SLOT_TILE[slot];
  const Icon = tile.icon;
  return (
    <div
      className={`flex h-[96px] flex-col justify-center gap-1 rounded-2xl border border-[rgba(21,61,43,0.06)] p-3 font-sans ${tile.tileCls}`}
    >
      <span className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-forest-deep">
        <Icon className="h-5 w-5 shrink-0" aria-hidden />
        {tile.label}
      </span>
      <span className="text-[11px] leading-none text-muted-grey">{tile.tagline}</span>
    </div>
  );
}

// ------------------------------------------------------------------ picker
interface RecipePickerProps {
  open: boolean;
  title: string;
  slot: MealSlot;
  onClose: () => void;
  onPick: (recipe: RecipeSummary) => void;
}

/** DESIGN §5.5 — recipe picker: slot-category recipes by default, search + favorites tabs, click to add. */
function RecipePicker({ open, title, slot, onClose, onPick }: RecipePickerProps) {
  const [tab, setTab] = useState<'search' | 'favorites'>('search');
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [showAll, setShowAll] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const slotCategory = SLOT_CATEGORY[slot];
  const category = showAll ? undefined : slotCategory.slug;

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setDebounced(q.trim()), 250);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [q]);

  const searchQuery = useQuery({
    queryKey: ['picker-search', debounced, category ?? 'all'],
    queryFn: () => textSearch({ q: debounced || undefined, category, limit: 20 }),
    enabled: open && tab === 'search',
    staleTime: 30_000,
  });

  const favQuery = useQuery({
    queryKey: ['picker-favorites'],
    queryFn: () => listFavorites(),
    enabled: open && tab === 'favorites',
    staleTime: 60_000,
  });

  const favorites = favQuery.data?.items ?? [];
  const favResults = category
    ? favorites.filter((recipe) => recipe.category.slug === category)
    : favorites;
  const results = tab === 'search' ? searchQuery.data?.items ?? [] : favResults;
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

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-tint px-3 py-2 text-xs text-muted-grey">
        <span>
          {showAll
            ? 'Showing recipes from every category.'
            : `Showing ${slotCategory.label} recipes for this slot.`}
        </span>
        <label className="flex cursor-pointer items-center gap-1.5 font-semibold text-ink-deep">
          <input
            type="checkbox"
            checked={showAll}
            onChange={(event) => setShowAll(event.target.checked)}
            className="h-3.5 w-3.5 cursor-pointer accent-forest-deep"
          />
          Show all recipes
        </label>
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
            {tab === 'search'
              ? showAll
                ? 'No recipes found.'
                : `No ${slotCategory.label.toLowerCase()} recipes found. Try "Show all recipes".`
              : showAll
                ? 'No favorites yet — tap the heart on a recipe.'
                : `No ${slotCategory.label.toLowerCase()} favorites yet. Try "Show all recipes".`}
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
  onDuplicate: (entry: PlanEntry, targetDate: string) => void;
}

function CellContent({
  date,
  slot,
  entry,
  handlers,
  days,
}: {
  date: string;
  slot: MealSlot;
  entry?: PlanEntry;
  handlers: CellHandlers;
  days: string[];
}) {
  if (!entry) {
    return (
      <button
        type="button"
        onClick={() => handlers.onAdd(date, slot)}
        aria-label={`Add ${slotTitle(slot)} on ${formatDay(date)}`}
        className="relative flex h-[96px] w-full cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-2xl border-[1.5px] border-dashed border-[rgba(91,140,42,0.4)] bg-[#EEF3E2] text-[#5B8C2A] transition-colors hover:border-[#5B8C2A] hover:bg-[#E3EDD3]"
      >
        <Plus className="h-4 w-4" aria-hidden />
        <span className="whitespace-nowrap text-[11px] font-semibold">Add Recipe</span>
      </button>
    );
  }

  return <CellCard date={date} slot={slot} entry={entry} handlers={handlers} days={days} />;
}

function CellCard({
  date,
  slot,
  entry,
  handlers,
  days,
}: {
  date: string;
  slot: MealSlot;
  entry: PlanEntry;
  handlers: CellHandlers;
  days: string[];
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [dupOpen, setDupOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
        setDupOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        setDupOpen(false);
      }
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  function closeMenu() {
    setMenuOpen(false);
    setDupOpen(false);
  }

  return (
    <div ref={rootRef} className="relative flex h-full w-full items-center">
      <div className="group relative flex h-[96px] w-full min-w-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-2xl border border-[#153D2B]/10 bg-white p-2 text-center shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
        {entry.recipe.coverImageUrl ? (
          <img
            src={entry.recipe.coverImageUrl}
            alt=""
            className="h-9 w-9 shrink-0 rounded-full object-cover"
          />
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-tint text-muted-grey">
            <Utensils className="h-4 w-4" aria-hidden />
          </span>
        )}

        <p
          className={`w-full truncate text-[12px] font-semibold leading-tight ${
            entry.completed ? 'text-muted-grey line-through' : 'text-[#14281E]'
          }`}
          title={entry.recipe.title}
        >
          {entry.recipe.title}
        </p>
        <p className="w-full truncate text-[10px] text-[#3F4A43]">
          {entry.servings} {entry.servings === 1 ? 'serving' : 'servings'}
        </p>

        <button
          type="button"
          aria-label={`Options for ${entry.recipe.title}`}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
          className={`absolute right-1 top-1 h-6 w-6 cursor-pointer items-center justify-center rounded-full text-muted-grey transition-colors hover:bg-[#EEF3E2] hover:text-ink-deep focus-visible:flex ${
            menuOpen ? 'flex' : 'hidden group-hover:flex'
          }`}
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden />
        </button>

        {entry.completed && (
          <span
            aria-hidden
            className="absolute bottom-1 right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-forest-deep text-white"
          >
            <Check className="h-2.5 w-2.5" />
          </span>
        )}
      </div>

      {menuOpen && (
        <div
          role="menu"
          aria-label={`Options for ${entry.recipe.title}`}
          className="absolute right-0 top-[calc(100%+4px)] z-50 w-48 rounded-xl border border-forest/10 bg-card py-1 shadow-soft"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeMenu();
              handlers.onAdd(date, slot);
            }}
            className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-[13px] text-ink-deep transition-colors hover:bg-tint"
          >
            <RefreshCw className="h-3.5 w-3.5 text-muted-grey" aria-hidden />
            Change recipe
          </button>

          <div
            className="relative"
            onMouseEnter={() => setDupOpen(true)}
            onMouseLeave={() => setDupOpen(false)}
          >
            <button
              type="button"
              role="menuitem"
              aria-expanded={dupOpen}
              onClick={() => setDupOpen((open) => !open)}
              className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-[13px] text-ink-deep transition-colors hover:bg-tint"
            >
              <Copy className="h-3.5 w-3.5 text-muted-grey" aria-hidden />
              Duplicate to day
              <ChevronRight className="ml-auto h-3.5 w-3.5 text-muted-grey" aria-hidden />
            </button>
            {dupOpen && (
              <div
                role="menu"
                aria-label="Duplicate to day"
                className="absolute left-0 top-full mt-1 w-36 rounded-xl border border-forest/10 bg-card py-1 shadow-soft"
              >
                {days
                  .filter((day) => day !== date)
                  .map((day) => (
                    <button
                      key={day}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeMenu();
                        handlers.onDuplicate(entry, day);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between px-3 py-1.5 text-left text-[13px] text-ink-deep transition-colors hover:bg-tint"
                    >
                      <span>{dayName(day)}</span>
                      <span className="tabular-nums text-muted-grey">{dayNumber(day)}</span>
                    </button>
                  ))}
              </div>
            )}
          </div>

          <div className="my-1 border-t border-forest/10" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeMenu();
              handlers.onToggle(entry);
            }}
            className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-[13px] text-ink-deep transition-colors hover:bg-tint"
          >
            <Check className="h-3.5 w-3.5 text-muted-grey" aria-hidden />
            {entry.completed ? 'Mark as not cooked' : 'Mark as cooked'}
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeMenu();
              handlers.onRemove(entry);
            }}
            className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-[13px] text-red-600 transition-colors hover:bg-red-50"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden />
            Remove meal
          </button>
        </div>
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
  onClear: () => void;
  clearing: boolean;
}

/** Small icon per reference grocery group (E16 order). */
const GROUP_ICON: Record<GroceryGroup, LucideIcon> = {
  Vegetables: Carrot,
  Fruits: Apple,
  Grains: Wheat,
  Dairy: Milk,
  Pulses: Bean,
  Spices: Flame,
  Pantry: Cookie,
  Others: Package,
};

function downloadFile(filename: string, mime: string, content: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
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
  onClear,
  clearing,
}: GroceryPanelProps) {
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('');
  const [collapsed, setCollapsed] = useState<Partial<Record<GroceryGroup, boolean>>>({});
  const [clearOpen, setClearOpen] = useState(false);
  const [dlOpen, setDlOpen] = useState(false);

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

  function exportTxt() {
    const lines = [`Grocery list — ${formatWeekRange(weekStart)}`];
    for (const { group, items: groupItems } of groupGroceryItems(items ?? [])) {
      lines.push('', `${group}:`);
      for (const item of groupItems) lines.push(`- ${formatGroceryItem(item)}`);
    }
    downloadFile(`grocery-list-${weekStart}.txt`, 'text/plain;charset=utf-8', lines.join('\n'));
    setDlOpen(false);
  }

  function exportCsv() {
    const esc = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const rows = ['name,quantity,unit,group,checked'];
    for (const item of items ?? []) {
      rows.push(
        [
          esc(item.name),
          item.quantity ?? '',
          item.unit ?? '',
          esc(groceryGroup(item.category)),
          item.checked ? 'yes' : 'no',
        ].join(','),
      );
    }
    downloadFile(`grocery-list-${weekStart}.csv`, 'text/csv;charset=utf-8', rows.join('\n'));
    setDlOpen(false);
  }

  return (
    <aside className="sticky top-24 flex max-h-[calc(100vh-7rem)] w-full flex-col rounded-3xl border border-forest/10 bg-white p-5 shadow-soft">
      {/* Header — stays visible; only the list below scrolls */}
      <div className="shrink-0">
        <div className="flex items-center gap-2">
          <ShoppingBasket className="h-5 w-5 shrink-0 text-accent-green" aria-hidden />
          <h2 className="font-sans text-[18px] font-semibold text-ink-deep">Grocery List</h2>
          <span className="ml-auto rounded-full bg-tint px-2.5 py-0.5 text-xs font-bold tabular-nums text-forest-deep">
            {done} / {total}
          </span>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <div
            className="h-2 flex-1 overflow-hidden rounded-full bg-tint"
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Grocery list progress"
          >
            <div
              className="h-full rounded-full bg-accent-green transition-all duration-300"
              style={{ width: `${percent}%` }}
            />
          </div>
          <span className="text-[11px] font-semibold tabular-nums text-forest-deep">{percent}%</span>
        </div>
      </div>

      {/* Scrollable list area — the only part that scrolls */}
      <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1" style={{ scrollbarWidth: 'thin' }}>
        {loading && <p className="py-4 text-sm text-muted-grey">Loading…</p>}

        {!loading && missing && (
          <div className="rounded-xl border border-dashed border-forest/10 px-4 py-6 text-center">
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

        {!loading && !missing && items && items.length === 0 && (
          <p className="py-4 text-center text-sm text-muted-grey">
            Empty list — add an item or regenerate from the plan.
          </p>
        )}

        {!loading &&
          !missing &&
          items &&
          items.length > 0 &&
          groupGroceryItems(items).map(({ group, items: groupItems }) => {
            const isCollapsed = collapsed[group] === true;
            const GroupIcon = GROUP_ICON[group];
            return (
              <div key={group} className="border-b border-forest/5 py-1 last:border-b-0">
                <button
                  type="button"
                  aria-expanded={!isCollapsed}
                  onClick={() => setCollapsed((state) => ({ ...state, [group]: !state[group] }))}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-1 py-1.5 text-left transition-colors hover:bg-tint/60"
                >
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 text-muted-grey transition-transform ${
                      isCollapsed ? '-rotate-90' : ''
                    }`}
                    aria-hidden
                  />
                  <GroupIcon className="h-4 w-4 shrink-0 text-accent-green" aria-hidden />
                  <span className="text-[12px] font-semibold text-ink-deep">{group}</span>
                  <span className="ml-auto text-[11px] text-muted-grey">
                    ({groupItems.length} {groupItems.length === 1 ? 'item' : 'items'})
                  </span>
                </button>
                {!isCollapsed && (
                  <ul className="space-y-0.5 pb-1">
                    {groupItems.map((item) => (
                      <li
                        key={item.id}
                        className="group flex items-center gap-2 rounded-lg px-1 py-1.5 hover:bg-tint/60"
                      >
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={item.checked}
                          aria-label={`Mark ${item.name} as ${item.checked ? 'not bought' : 'bought'}`}
                          onClick={() => onCheck(item, !item.checked)}
                          className={`flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                            item.checked
                              ? 'border-forest-deep bg-forest-deep text-white'
                              : 'border-forest/10 bg-white hover:border-forest-deep'
                          }`}
                        >
                          {item.checked && <Check className="h-3 w-3" aria-hidden />}
                        </button>
                        <p
                          className={`min-w-0 flex-1 truncate text-sm leading-snug ${
                            item.checked ? 'text-muted-grey line-through' : 'text-ink-deep'
                          }`}
                          title={
                            item.origins.length > 0
                              ? `Needed for: ${item.origins.map((origin) => origin.title).join(', ')}`
                              : undefined
                          }
                        >
                          {formatGroceryItem(item)}
                        </p>
                        <button
                          type="button"
                          aria-label={`Remove ${item.name}`}
                          onClick={() => onRemove(item)}
                          className="cursor-pointer rounded p-1 text-muted-grey opacity-100 transition-opacity hover:text-ink-deep focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
      </div>

      {/* Footer — stays visible while the list exists */}
      {!loading && !missing && items && (
        <div className="mt-3 shrink-0 space-y-2 border-t border-forest/10 pt-3">
          {addOpen ? (
            <form onSubmit={submit} className="space-y-2">
              {addError && <p className="text-xs text-terracotta-dark">{addError}</p>}
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Item name"
                autoFocus
                maxLength={60}
                className="w-full rounded-full border border-forest/10 px-3.5 py-2 text-sm outline-none focus:border-accent-green"
              />
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <input
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  placeholder="Qty"
                  inputMode="decimal"
                  className="w-full min-w-0 rounded-full border border-forest/10 px-3 py-2 text-sm outline-none focus:border-accent-green sm:w-20"
                />
                <input
                  value={unit}
                  onChange={(event) => setUnit(event.target.value)}
                  placeholder="Unit"
                  maxLength={20}
                  className="w-full min-w-0 rounded-full border border-forest/10 px-3 py-2 text-sm outline-none focus:border-accent-green sm:w-24"
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  className="w-full sm:flex-1"
                  loading={adding}
                >
                  Add
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="w-full"
                  onClick={() => setAddOpen(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="w-full cursor-pointer rounded-full bg-forest-deep py-2.5 text-sm font-semibold text-white transition-colors hover:bg-forest-night"
            >
              + Add Item
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setClearOpen(true)}
              disabled={clearing || total === 0}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#FDECEC] px-3 py-2 text-[13px] font-semibold text-red-600 transition-colors hover:bg-[#fbdedd] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
              Clear List
            </button>
            <div
              className="relative"
              onMouseEnter={() => setDlOpen(true)}
              onMouseLeave={() => setDlOpen(false)}
            >
              <button
                type="button"
                aria-expanded={dlOpen}
                onClick={() => setDlOpen((open) => !open)}
                className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-forest/15 px-3 py-2 text-[13px] font-semibold text-ink-deep transition-colors hover:bg-tint"
              >
                <Download className="h-3.5 w-3.5" aria-hidden />
                Download
              </button>
              {dlOpen && (
                <div
                  role="menu"
                  aria-label="Download grocery list"
                  className="absolute bottom-full right-0 z-40 mb-1 w-32 rounded-xl border border-forest/10 bg-card py-1 shadow-soft"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={exportTxt}
                    className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-[13px] text-ink-deep transition-colors hover:bg-tint"
                  >
                    <FileText className="h-3.5 w-3.5 text-muted-grey" aria-hidden />
                    .txt
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={exportCsv}
                    className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-[13px] text-ink-deep transition-colors hover:bg-tint"
                  >
                    <Table className="h-3.5 w-3.5 text-muted-grey" aria-hidden />
                    .csv
                  </button>
                  <div className="my-1 border-t border-forest/10" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setDlOpen(false);
                      window.print();
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-[13px] text-ink-deep transition-colors hover:bg-tint"
                  >
                    <Printer className="h-3.5 w-3.5 text-muted-grey" aria-hidden />
                    Print
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <Modal
        open={clearOpen}
        title="Clear grocery list?"
        onClose={() => setClearOpen(false)}
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setClearOpen(false)}>
              Cancel
            </Button>
            <button
              type="button"
              disabled={clearing}
              onClick={() => {
                setClearOpen(false);
                onClear();
              }}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-red-600 px-4 py-2 font-sans text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
              Clear list
            </button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-muted-grey">
          Remove all {total} item{total === 1 ? '' : 's'} from {formatWeekRange(weekStart)}&rsquo;s
          list? Manual and generated items will be deleted — this cannot be undone.
        </p>
      </Modal>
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

  const days = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  const todayIdx = days.findIndex(isToday);
  const cellKey = (date: string, slot: MealSlot) => `${date}|${slot}`;
  const entryAt = new Map(entries.map((entry) => [cellKey(entry.date, entry.slot), entry]));
  const totals = sumNutrition(entries);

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

  const clearMut = useMutation({
    mutationFn: async () => {
      const current = groceryQuery.data?.items ?? [];
      await Promise.all(current.map((item) => removeGroceryItem(item.id)));
    },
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
    onDuplicate: (entry, targetDate) =>
      upsertMut.mutate({
        date: targetDate,
        slot: entry.slot,
        recipeId: entry.recipeId,
        servings: entry.servings,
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

  const todayInWeek = days.find(isToday);

  return (
    <div className="mx-auto w-full max-w-[1360px] px-6 pb-16 lg:px-10">
      {/* Page header — reference mockup (light, not the dark inner-page banner) */}
      <header className="relative pb-6">
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-x-8 gap-y-6">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-widest text-accent-green">
              <Leaf className="h-3.5 w-3.5" aria-hidden />
              Plan • Cook • Enjoy
            </p>
            <h1 className="mt-2.5 font-heading text-[36px] font-semibold leading-[1.05] text-ink-deep sm:text-[48px] lg:text-[64px]">
              Your Weekly <em className="italic text-accent-green">Meal Plan</em>
            </h1>
            <p className="mt-3 max-w-xl text-[16px] leading-relaxed text-muted-grey">
              Plan your meals, organize your ingredients, and make cooking easier.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Week switcher */}
            <div className="flex items-center gap-1 rounded-full border border-forest/10 bg-card px-1.5 py-1 shadow-soft">
              <button
                type="button"
                aria-label="Previous week"
                onClick={() => setWeekStart(addDays(weekStart, -7))}
                className="cursor-pointer rounded-full p-1.5 text-ink-deep transition-colors hover:bg-tint"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden />
              </button>
              <span className="flex items-center gap-1.5 whitespace-nowrap px-1 text-[15px] font-semibold text-ink-deep">
                <Calendar className="h-4 w-4 text-accent-green" aria-hidden />
                {formatWeekRangeFull(weekStart)}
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

            {/* Today pill */}
            <button
              type="button"
              onClick={() => setWeekStart(mondayOfToday())}
              className="flex cursor-pointer items-center gap-1.5 rounded-full bg-[#E3EDD3] px-3.5 py-2 text-[13px] font-semibold text-forest-deep transition-colors hover:bg-[#d5e5c2]"
            >
              <Calendar className="h-3.5 w-3.5" aria-hidden />
              {todayPillLabel()}
            </button>

            {/* Generate grocery list */}
            <Button
              disabled={!plan || entries.length === 0}
              loading={generateMut.isPending}
              onClick={handleGenerate}
              className="gap-2.5 px-5"
            >
              <ShoppingBasket className="h-4 w-4" aria-hidden />
              Generate Grocery List
              <Sparkles className="h-3.5 w-3.5 text-[#A8D46A]" aria-hidden />
            </Button>
          </div>
        </div>
      </header>

      {actionError && (
        <p
          role="alert"
          className="mt-2 rounded-xl border border-terracotta/40 bg-terracotta/10 px-4 py-2 text-sm text-terracotta-dark"
        >
          {actionError}
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px] items-start">
        <div className="min-w-0">
          {planQuery.isLoading && (
            <div className="grid grid-cols-3 gap-3 lg:grid-cols-7">
              {Array.from({ length: 7 }, (_, i) => (
                <div key={i} className="h-24 animate-pulse rounded-xl bg-tint" />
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
              {/* Desktop — explicit-placement 7×3 grid (reference mockup) */}
              <div className="hidden rounded-3xl border border-[rgba(21,61,43,0.1)] bg-white p-4 shadow-[0_8px_24px_rgba(0,0,0,0.08)] lg:block">
                <div className="grid grid-cols-[110px_repeat(7,minmax(0,1fr))] grid-rows-[auto_repeat(3,96px)] gap-2">
                  {/* Today-column highlight — first in DOM so cells paint above it */}
                  {todayIdx >= 0 && (
                    <div
                      aria-hidden
                      className="pointer-events-none relative rounded-2xl bg-[#E3EDD3]"
                      style={{ gridColumn: todayIdx + 2, gridRow: '1 / -1' }}
                    />
                  )}

                  {/* Corner cell */}
                  <div className="relative" style={{ gridColumn: 1, gridRow: 1 }} />

                  {/* Day headers */}
                  {days.map((day, colIdx) => (
                    <div
                      key={day}
                      className="relative flex flex-col items-center justify-center gap-1 py-1"
                      style={{ gridColumn: colIdx + 2, gridRow: 1 }}
                    >
                      <span className="text-[13px] leading-none text-muted-grey">{dayName(day)}</span>
                      <span className="text-[20px] font-semibold leading-none tabular-nums text-ink-deep">
                        {dayNumber(day)}
                      </span>
                      {isToday(day) && (
                        <span className="rounded-full bg-forest-deep px-2 py-0.5 text-[10px] font-bold leading-none text-white">
                          Today
                        </span>
                      )}
                    </div>
                  ))}

                  {/* Meal rows */}
                  {MEAL_SLOTS.map((slot, rowIdx) => (
                    <Fragment key={slot}>
                      <div className="relative min-w-0" style={{ gridColumn: 1, gridRow: rowIdx + 2 }}>
                        <MealLabelTile slot={slot} />
                      </div>
                      {days.map((day, colIdx) => (
                        <div
                          key={cellKey(day, slot)}
                          className="relative min-w-0"
                          style={{ gridColumn: colIdx + 2, gridRow: rowIdx + 2 }}
                        >
                          <CellContent
                            date={day}
                            slot={slot}
                            entry={entryAt.get(cellKey(day, slot))}
                            handlers={handlers}
                            days={days}
                          />
                        </div>
                      ))}
                    </Fragment>
                  ))}
                </div>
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
                              days={days}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Weekly nutrition summary — computed from the planned recipes */}
              <div className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-4 rounded-3xl bg-[#EEF3E2] px-6 py-4">
                <div className="flex items-center gap-3">
                  <Flame className="h-5 w-5 shrink-0 text-terracotta" aria-hidden />
                  <div>
                    <p className="text-[15px] font-bold leading-tight text-forest-deep">
                      ~{totals.kcal.toLocaleString('en-US')} kcal
                    </p>
                    <p className="mt-0.5 text-[11px] leading-tight text-muted-grey">
                      Total Calories / Week
                    </p>
                  </div>
                </div>
                <div className="hidden h-9 w-px bg-forest/15 sm:block" aria-hidden />
                <div className="flex items-center gap-3">
                  <Dumbbell className="h-5 w-5 shrink-0 text-forest-deep" aria-hidden />
                  <div>
                    <p className="text-[15px] font-bold leading-tight text-forest-deep">
                      ~{Math.round(totals.protein)}g
                    </p>
                    <p className="mt-0.5 text-[11px] leading-tight text-muted-grey">Protein / Week</p>
                  </div>
                </div>
                <div className="hidden h-9 w-px bg-forest/15 sm:block" aria-hidden />
                <div className="flex items-center gap-3">
                  <Leaf className="h-5 w-5 shrink-0 text-accent-green" aria-hidden />
                  <div>
                    <p className="text-[15px] font-bold leading-tight text-forest-deep">
                      Healthy &amp; Balanced
                    </p>
                    <p className="mt-0.5 text-[11px] leading-tight text-muted-grey">
                      A perfect meal plan for you
                    </p>
                  </div>
                </div>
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
          onClear={() => clearMut.mutate()}
          clearing={clearMut.isPending}
        />
      </div>

      <RecipePicker
        key={picker ? `${picker.date}|${picker.slot}` : 'closed'}
        open={picker !== null}
        title={pickerTitle}
        slot={picker?.slot ?? 'DINNER'}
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
  );
}
