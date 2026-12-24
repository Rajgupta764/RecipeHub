import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChefHat, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/toastContext';
import { getErrorMessage } from '../../lib/api';
import {
  deleteDish,
  formatINR,
  updateDish,
  type Dish,
  type ManagedKitchen,
} from '../../lib/marketplace';
import { DishFormModal } from './DishFormModal';

interface DishManagerProps {
  kitchen: Pick<ManagedKitchen, 'id' | 'name' | 'dishes'>;
}

/** Owner/admin menu editor: availability toggle, add/edit/delete dishes. */
export function DishManager({ kitchen }: DishManagerProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Dish | null>(null);

  const invalidateMenus = () => {
    queryClient.invalidateQueries({ queryKey: ['kitchens'] });
    queryClient.invalidateQueries({ queryKey: ['kitchen'] });
    queryClient.invalidateQueries({ queryKey: ['my-kitchens'] });
    queryClient.invalidateQueries({ queryKey: ['admin-kitchens'] });
  };

  const toggle = useMutation({
    mutationFn: (dish: Dish) => updateDish(kitchen.id, dish.id, { available: !dish.available }),
    onSuccess: (updated) => {
      invalidateMenus();
      toast(updated.available ? `${updated.name} is available` : `${updated.name} marked sold out`);
    },
    onError: (err) => {
      toast(getErrorMessage(err), 'error');
      invalidateMenus();
    },
  });

  const remove = useMutation({
    mutationFn: (dish: Dish) => deleteDish(kitchen.id, dish.id),
    onSuccess: (_data, dish) => {
      invalidateMenus();
      toast(`${dish.name} removed from the menu`);
    },
    onError: (err) => {
      toast(getErrorMessage(err), 'error');
      invalidateMenus();
    },
  });

  const categories = [...new Set(kitchen.dishes.map((dish) => dish.category))];

  function openAdd() {
    setEditing(null);
    setModalOpen(true);
  }

  function openEdit(dish: Dish) {
    setEditing(dish);
    setModalOpen(true);
  }

  function handleDelete(dish: Dish) {
    if (window.confirm(`Delete “${dish.name}” from the menu? Past orders keep their snapshot.`)) {
      remove.mutate(dish);
    }
  }

  return (
    <div className="mt-4 rounded-card border border-forest/10 bg-card p-4 shadow-soft sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="font-heading text-lg font-semibold text-forest-deep">
            Menu · {kitchen.dishes.length} dish{kitchen.dishes.length === 1 ? '' : 'es'}
          </h4>
          <p className="text-xs text-muted-grey">
            Toggle availability, edit prices or add a new dish for {kitchen.name}.
          </p>
        </div>
        <Button size="sm" onClick={openAdd}>
          <Plus className="h-4 w-4" aria-hidden />
          Add dish
        </Button>
      </div>

      {kitchen.dishes.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-forest/15 px-4 py-8 text-center text-sm text-muted-grey">
          No dishes yet — add your first dish to open the menu.
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {kitchen.dishes.map((dish) => (
            <li key={dish.id} className="flex flex-wrap items-start gap-3 py-3 sm:flex-nowrap">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-sage">
                {dish.imageUrl ? (
                  <img src={dish.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-muted-grey">
                    <ChefHat className="h-5 w-5" aria-hidden />
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    aria-label={dish.isVeg ? 'Vegetarian' : 'Non-vegetarian'}
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border ${
                      dish.isVeg ? 'border-veg' : 'border-terracotta'
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${dish.isVeg ? 'bg-veg' : 'bg-terracotta'}`} />
                  </span>
                  <span className="font-semibold text-forest-deep">{dish.name}</span>
                  <span className="rounded-full bg-tint px-2 py-0.5 text-[11px] font-semibold text-forest-deep">
                    {dish.category}
                  </span>
                  {!dish.available && (
                    <span className="rounded-full bg-terracotta/10 px-2 py-0.5 text-[11px] font-semibold text-terracotta">
                      Sold out
                    </span>
                  )}
                  {dish.flaggedForReview && (
                    <span className="rounded-full bg-terracotta/10 px-2 py-0.5 text-[11px] font-semibold text-terracotta">
                      Needs attention
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-forest-deep">
                  {formatINR(dish.priceCents)}
                  <span className="ml-2 text-xs text-muted-grey">· {dish.prepTimeMin} min</span>
                </p>
                {dish.description && (
                  <p className="mt-0.5 line-clamp-1 text-xs text-muted-grey">{dish.description}</p>
                )}
                {dish.flaggedForReview && (
                  <p className="mt-1 text-xs text-terracotta">
                    Under admin review{dish.flagReason ? `: ${dish.flagReason}` : '.'}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  loading={toggle.isPending && toggle.variables?.id === dish.id}
                  onClick={() => toggle.mutate(dish)}
                >
                  {dish.available ? 'Mark sold out' : 'Make available'}
                </Button>
                <button
                  type="button"
                  aria-label={`Edit ${dish.name}`}
                  disabled={remove.isPending}
                  onClick={() => openEdit(dish)}
                  className="cursor-pointer rounded-full p-2 text-muted-grey transition-colors hover:bg-tint hover:text-forest-deep disabled:opacity-50"
                >
                  <Pencil className="h-4 w-4" aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${dish.name}`}
                  disabled={remove.isPending}
                  onClick={() => handleDelete(dish)}
                  className="cursor-pointer rounded-full p-2 text-muted-grey transition-colors hover:bg-terracotta/10 hover:text-terracotta disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {modalOpen && (
        <DishFormModal
          kitchenId={kitchen.id}
          dish={editing}
          categories={categories}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
  );
}
