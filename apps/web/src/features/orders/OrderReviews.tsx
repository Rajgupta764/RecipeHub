import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/toastContext';
import { getErrorMessage } from '../../lib/api';
import {
  submitDishReview,
  type OrderDishReview,
  type OrderItem,
} from '../../lib/marketplace';

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`h-3.5 w-3.5 ${n <= value ? 'fill-accent-green text-accent-green' : 'text-line'}`}
          aria-hidden
        />
      ))}
    </span>
  );
}

function DishReviewForm({
  orderId,
  dishId,
  dishName,
}: {
  orderId: string;
  dishId: string;
  dishName: string;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      submitDishReview(orderId, {
        dishId,
        stars,
        ...(comment.trim() ? { comment: comment.trim() } : {}),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['order', orderId] });
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      queryClient.invalidateQueries({ queryKey: ['kitchen'] });
      queryClient.invalidateQueries({ queryKey: ['admin-reviews'] });
      toast(`Review for ${dishName} submitted`);
    },
    onError: (err) => toast(getErrorMessage(err), 'error'),
  });

  return (
    <li className="rounded-xl border border-forest/10 bg-cream/50 p-4">
      <p className="font-semibold text-forest-deep">{dishName}</p>
      <div className="mt-2 flex items-center gap-1" role="group" aria-label={`Rate ${dishName}`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`${n} star${n === 1 ? '' : 's'}`}
            aria-pressed={n === stars}
            onClick={() => setStars(n)}
            className="cursor-pointer rounded p-0.5 transition-transform hover:scale-110"
          >
            <Star
              className={`h-5 w-5 ${n <= stars ? 'fill-accent-green text-accent-green' : 'text-line'}`}
              aria-hidden
            />
          </button>
        ))}
        <span className="ml-1 text-xs text-muted-grey">{stars} / 5</span>
      </div>
      <textarea
        rows={2}
        maxLength={500}
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        placeholder="Optional note about taste, portion or packaging…"
        aria-label={`Review comment for ${dishName}`}
        className="mt-2 w-full rounded-xl border border-forest/10 bg-card px-3.5 py-2.5 text-sm text-ink-deep outline-none placeholder:text-muted-grey/70 focus:ring-2 focus:ring-accent-green"
      />
      <Button
        size="sm"
        className="mt-2"
        loading={mutation.isPending}
        onClick={() => mutation.mutate()}
      >
        Submit review
      </Button>
    </li>
  );
}

export function OrderReviews({
  orderId,
  items,
  reviews,
  canReview,
}: {
  orderId: string;
  items: OrderItem[];
  reviews: OrderDishReview[];
  canReview: boolean;
}) {
  const reviewedDishIds = new Set(reviews.map((review) => review.dishId));
  const itemNames = new Map(items.map((item) => [item.dishId, item.name]));
  const remaining = items.filter(
    (item): item is OrderItem & { dishId: string } =>
      item.dishId !== null && !reviewedDishIds.has(item.dishId),
  );

  return (
    <div className="rounded-card border border-forest/10 bg-card p-6 shadow-soft">
      <h2 className="font-heading text-xl font-semibold text-forest-deep">Dish reviews</h2>
      <p className="mt-1 text-xs text-muted-grey">
        Reviews are tied to delivered orders and appear on the kitchen menu.
      </p>

      {reviews.length > 0 && (
        <ul className="mt-4 space-y-3">
          {reviews.map((review) => (
            <li key={review.id} className="rounded-xl border border-forest/10 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-forest-deep">
                  {itemNames.get(review.dishId) ?? 'Dish'}
                </span>
                <Stars value={review.stars} />
              </div>
              {review.comment && (
                <p className="mt-1.5 text-sm text-ink-deep">{review.comment}</p>
              )}
              {review.status === 'HIDDEN' && (
                <p className="mt-1.5 text-xs font-semibold text-terracotta">
                  Hidden by moderation
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      {canReview && remaining.length > 0 && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold text-forest-deep">Rate the dishes you received</h3>
          <ul className="mt-3 space-y-3">
            {remaining.map((item) => (
              <DishReviewForm
                key={item.id}
                orderId={orderId}
                dishId={item.dishId}
                dishName={item.name}
              />
            ))}
          </ul>
        </div>
      )}

      {canReview && remaining.length === 0 && reviews.length === 0 && (
        <p className="mt-4 text-sm text-muted-grey">No dishes available to review on this order.</p>
      )}
    </div>
  );
}
