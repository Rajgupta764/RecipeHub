import { useMutation, useQuery } from '@tanstack/react-query';
import { ChefHat, Clock, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { RecipeCard } from '../../components/ui/RecipeCard';
import { RecipeCardSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/toastContext';
import { askKitchen, type KitchenAskInput, type KitchenResult } from '../../lib/ai';
import {
  addDays,
  fetchWeekPlan,
  formatDay,
  isToday,
  MEAL_SLOTS,
  mondayOfToday,
  upsertPlanEntry,
  type MealSlot,
} from '../../lib/planner';
import { toCardData } from '../../lib/recipes';
import { useAuth } from '../auth/authStore';

const EXAMPLES = [
  'rice and chicken',
  '2 potatoes, 1 onion',
  'paneer and peas, under 30 minutes',
  'bread, eggs, milk for breakfast',
];

const TIME_OPTIONS = [
  { label: 'Any time', value: '' },
  { label: '≤ 15 min', value: '15' },
  { label: '≤ 30 min', value: '30' },
  { label: '≤ 60 min', value: '60' },
];

const SLOT_LABELS: Record<MealSlot, string> = {
  BREAKFAST: 'Breakfast',
  LUNCH: 'Lunch',
  DINNER: 'Dinner',
};

function weekDays(): string[] {
  const monday = mondayOfToday();
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** AI Kitchen Assistant (FEATURES C6): one natural-language line about the
 * fridge in, blended-scored picks + chef tip out; each pick adds to the plan. */
export function AiKitchenPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const user = useAuth((s) => s.user);

  const [text, setText] = useState('');
  const [maxTime, setMaxTime] = useState('');
  const [veg, setVeg] = useState(false);
  const [submitted, setSubmitted] = useState<KitchenAskInput | null>(null);

  const [planning, setPlanning] = useState<KitchenResult | null>(null);
  const days = weekDays();
  const [planDay, setPlanDay] = useState(() => days.find(isToday) ?? days[0]);
  const [planSlot, setPlanSlot] = useState<MealSlot>('DINNER');

  const assistQuery = useQuery({
    queryKey: ['ai-kitchen', submitted],
    queryFn: () => askKitchen(submitted as KitchenAskInput),
    enabled: submitted !== null,
    staleTime: 10 * 60_000,
  });

  const planMutation = useMutation({
    mutationFn: async (result: KitchenResult) => {
      const plan = await fetchWeekPlan(mondayOfToday());
      await upsertPlanEntry(plan.id, {
        date: planDay,
        slot: planSlot,
        recipeId: result.recipe.id,
        servings: result.recipe.servings,
      });
    },
    onSuccess: () => {
      toast(`Added to ${SLOT_LABELS[planSlot]} on ${formatDay(planDay)}`);
      setPlanning(null);
    },
    onError: () => toast('Could not add to your planner', 'error'),
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setSubmitted({
      text: trimmed,
      ...(maxTime ? { maxTimeMin: Number(maxTime) } : {}),
      ...(veg ? { veg: true } : {}),
    });
  }

  function plan(result: KitchenResult) {
    if (!user) {
      navigate('/login');
      return;
    }
    setPlanning(result);
  }

  const results = assistQuery.data?.results ?? [];
  const showSkeleton =
    assistQuery.isPending && submitted !== null;

  return (
    <>
      <PageHeader
        eyebrow="AI kitchen assistant"
        title={
          <>
            Tell us what's in your <span className="italic text-accent-green">kitchen</span>
          </>
        }
        description='List what you have — "rice and chicken" or "2 potatoes, 1 onion" — and we find dishes that use everything you entered.'
        crumbs={[{ label: 'AI Kitchen' }]}
      />

      <div className="container-page section">
        {/* Input panel */}
        <form
          onSubmit={submit}
          className="max-w-3xl rounded-card border border-forest/10 bg-card p-4 shadow-soft sm:p-6"
        >
          <label htmlFor="ai-kitchen-input" className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">
            What do you have?
          </label>
          <textarea
            id="ai-kitchen-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="e.g. 2 potatoes, 1 onion, some rice — quick and vegetarian"
            className="mt-3 w-full resize-none rounded-xl border border-forest/10 bg-card px-4 py-3 text-base text-ink-deep outline-none placeholder:text-muted-grey/70 focus:ring-2 focus:ring-accent-green"
          />

          <div className="mt-3 flex flex-wrap gap-2">
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => setText(example)}
                className="cursor-pointer rounded-full border border-forest/15 bg-tint px-3 py-1.5 text-xs text-forest-deep transition-colors hover:bg-sage"
              >
                {example}
              </button>
            ))}
          </div>

          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="flex items-center gap-3">
              <label htmlFor="ai-time" className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">
                Time
              </label>
              <select
                id="ai-time"
                value={maxTime}
                onChange={(e) => setMaxTime(e.target.value)}
                className="cursor-pointer rounded-xl border border-forest/10 bg-card px-3 py-1.5 text-sm text-ink-deep outline-none focus:ring-2 focus:ring-accent-green"
              >
                {TIME_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-deep">
              <input
                type="checkbox"
                checked={veg}
                onChange={(e) => setVeg(e.target.checked)}
                className="h-4 w-4 cursor-pointer accent-forest-deep"
              />
              Vegetarian only
            </label>

            <Button
              type="submit"
              variant="primary"
              loading={showSkeleton}
              disabled={!text.trim()}
              className="w-full sm:ml-auto sm:w-auto"
            >
              <Sparkles className="mr-2 h-4 w-4" aria-hidden />
              What can I cook?
            </Button>
          </div>
        </form>

        <p className="mt-3 max-w-3xl text-xs leading-relaxed text-muted-grey">
          Salt, oil, water and basic spices are assumed in your pantry. Every other ingredient you list is required.
        </p>

        {/* Status banners */}
        {assistQuery.data && (
          <div className="mt-6 max-w-3xl space-y-3">
            {!assistQuery.data.aiAssisted && (
              <div className="rounded-card border border-forest/10 bg-sage px-4 py-3 text-sm text-ink-deep">
                Smart-match mode — instant keyword matching is running (AI parsing is offline).
              </div>
            )}
            {assistQuery.data.matchMode === 'closest' && (
              <div className="rounded-card border border-forest/10 bg-tint px-4 py-3 text-sm leading-relaxed text-ink-deep">
                Closest matches — no recipe uses everything you entered yet. These picks use all of it but need a few extras; missing items are listed on each card.
              </div>
            )}
            {assistQuery.data.tip && (
              <div className="flex items-start gap-3 rounded-card border border-forest/10 bg-tint px-4 py-3">
                <ChefHat className="mt-0.5 h-5 w-5 shrink-0 text-terracotta" aria-hidden />
                <p className="text-sm leading-relaxed text-ink-deep">{assistQuery.data.tip}</p>
              </div>
            )}
          </div>
        )}

        {/* Results */}
        <div className="mt-6">
          {showSkeleton && (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 4 }, (_, i) => (
                <RecipeCardSkeleton key={i} />
              ))}
            </div>
          )}

          {!showSkeleton && assistQuery.isError && (
            <EmptyState
              icon={<Clock className="h-10 w-10" aria-hidden />}
              title="Couldn't reach the kitchen"
              description="The request failed — try again in a moment."
              actionLabel="Retry"
              onAction={() => assistQuery.refetch()}
            />
          )}

          {!showSkeleton && !assistQuery.isError && submitted !== null && results.length === 0 && (
            <EmptyState
              icon={<ChefHat className="h-10 w-10" aria-hidden />}
              title="Nothing matches that pantry yet"
              description="Try adding more ingredients, or loosen the time filter — even one or two items is enough to start."
            />
          )}

          {!showSkeleton && results.length > 0 && (
            <>
              <p className="mb-4 text-sm text-muted-grey">
                {assistQuery.data?.matchMode === 'closest'
                  ? `${results.length} closest match${results.length === 1 ? '' : 'es'} — ranked by fewest missing ingredients`
                  : `${results.length} ready-to-cook pick${results.length === 1 ? '' : 's'} — ranked by match, cooking time and rating`}
              </p>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {results.map((result) => (
                  <div key={result.recipe.id} className="flex flex-col gap-3">
                    <RecipeCard
                      recipe={{
                        ...toCardData(result.recipe),
                        totalMin: result.totalTimeMin,
                        match: result.match,
                      }}
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-ink-deep">
                        {result.match.missing.length === 0
                          ? 'Ready to cook'
                          : `Needs ${result.match.missing.length} more`}
                      </span>
                      <Button size="sm" variant="outline" onClick={() => plan(result)}>
                        Add to planner
                      </Button>
                    </div>
                    {result.match.missing.length > 0 && (
                      <p className="text-xs leading-snug text-muted-grey">
                        Missing: {result.match.missing.join(', ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add-to-planner day/slot picker */}
      <Modal
        open={planning !== null}
        title={`Plan "${planning?.recipe.title ?? ''}"`}
        onClose={() => setPlanning(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPlanning(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={planMutation.isPending}
              onClick={() => planning && planMutation.mutate(planning)}
            >
              Add to plan
            </Button>
          </>
        }
      >
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">Day</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {days.map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => setPlanDay(day)}
                className={`cursor-pointer rounded-full px-3 py-1.5 text-sm transition-colors ${
                  planDay === day
                    ? 'bg-forest-deep text-white'
                    : 'border border-line bg-card text-ink-deep hover:bg-tint'
                }`}
              >
                {formatDay(day)}
                {isToday(day) ? ' ·' : ''}
              </button>
            ))}
          </div>

          <p className="mt-5 text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">Slot</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {MEAL_SLOTS.map((slot) => (
              <button
                key={slot}
                type="button"
                onClick={() => setPlanSlot(slot)}
                className={`cursor-pointer rounded-full px-3 py-1.5 text-sm transition-colors ${
                  planSlot === slot
                    ? 'bg-forest-deep text-white'
                    : 'border border-line bg-card text-ink-deep hover:bg-tint'
                }`}
              >
                {SLOT_LABELS[slot]}
              </button>
            ))}
          </div>
        </div>
      </Modal>
    </>
  );
}
