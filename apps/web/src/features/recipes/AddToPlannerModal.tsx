import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/toastContext';
import { getErrorMessage } from '../../lib/api';
import {
  addDays,
  fetchWeekPlan,
  formatDay,
  isToday,
  MEAL_SLOTS,
  mondayOfToday,
  slotForCategory,
  upsertPlanEntry,
  type MealSlot,
} from '../../lib/planner';

const SLOT_LABEL: Record<MealSlot, string> = {
  BREAKFAST: 'Breakfast',
  LUNCH: 'Lunch',
  DINNER: 'Dinner',
};

const MIN_SERVINGS = 1;
const MAX_SERVINGS = 12;

export interface PlannerRecipe {
  id: string;
  title: string;
  category?: { name: string; slug: string };
}

interface AddToPlannerModalProps {
  recipe: PlannerRecipe;
  /** Servings currently selected on the recipe page — prefilled into the plan. */
  initialServings: number;
  onClose: () => void;
}

/** Recipe page → pick day, slot and servings → PUT the current week's plan. */
export function AddToPlannerModal({ recipe, initialServings, onClose }: AddToPlannerModalProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const weekStart = mondayOfToday();
  const days = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  const [day, setDay] = useState(() => days.find(isToday) ?? days[0]);
  const [slot, setSlot] = useState<MealSlot>(() => slotForCategory(recipe.category?.slug));
  const [servings, setServings] = useState(() =>
    Math.min(MAX_SERVINGS, Math.max(MIN_SERVINGS, Math.round(initialServings))),
  );

  const mutation = useMutation({
    mutationFn: async () => {
      const plan = await fetchWeekPlan(weekStart);
      return upsertPlanEntry(plan.id, {
        date: day,
        slot,
        recipeId: recipe.id,
        servings,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['plan'] });
      void queryClient.invalidateQueries({ queryKey: ['plan-history'] });
      toast(`Added to ${SLOT_LABEL[slot]} on ${formatDay(day)}`);
      onClose();
    },
    onError: (err) => toast(getErrorMessage(err), 'error'),
  });

  return (
    <Modal
      open
      title={`Add "${recipe.title}" to planner`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={mutation.isPending} onClick={() => mutation.mutate()}>
            Add to plan
          </Button>
        </>
      }
    >
      <div>
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">
          <Calendar className="h-3.5 w-3.5" aria-hidden /> Day
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {days.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={day === value}
              onClick={() => setDay(value)}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-sm transition-colors ${
                day === value
                  ? 'bg-forest-deep text-white'
                  : 'border border-forest/10 bg-card text-ink-deep hover:bg-tint'
              }`}
            >
              {formatDay(value)}
              {isToday(value) ? ' ·' : ''}
            </button>
          ))}
        </div>

        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">Slot</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {MEAL_SLOTS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={slot === value}
              onClick={() => setSlot(value)}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-sm transition-colors ${
                slot === value
                  ? 'bg-forest-deep text-white'
                  : 'border border-forest/10 bg-card text-ink-deep hover:bg-tint'
              }`}
            >
              {SLOT_LABEL[value]}
            </button>
          ))}
        </div>

        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">
          Servings for this meal
        </p>
        <div className="mt-2 flex items-center gap-3">
          <span className="flex items-center gap-1 rounded-full border border-forest/10 bg-card px-1 py-0.5">
            <button
              type="button"
              aria-label="Decrease planned servings"
              disabled={servings <= MIN_SERVINGS}
              onClick={() => setServings((value) => Math.max(MIN_SERVINGS, value - 1))}
              className="cursor-pointer rounded-full p-1.5 text-ink-deep hover:bg-tint disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </button>
            <strong className="min-w-7 text-center text-sm tabular-nums">{servings}</strong>
            <button
              type="button"
              aria-label="Increase planned servings"
              disabled={servings >= MAX_SERVINGS}
              onClick={() => setServings((value) => Math.min(MAX_SERVINGS, value + 1))}
              className="cursor-pointer rounded-full p-1.5 text-ink-deep hover:bg-tint disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" aria-hidden />
            </button>
          </span>
          <span className="text-sm text-muted-grey">serving{servings === 1 ? '' : 's'}</span>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted-grey">
          The grocery list will scale this recipe&rsquo;s ingredients to {servings} serving
          {servings === 1 ? '' : 's'} when you generate it.
        </p>
      </div>
    </Modal>
  );
}
