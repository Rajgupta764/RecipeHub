import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ChefHat, Flag, MapPin, Minus, Plus, Star, Store } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { ReportModal } from '../../components/ui/ReportModal';
import { Skeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/toastContext';
import { usePageMeta } from '../../hooks/usePageMeta';
import { getErrorMessage } from '../../lib/api';
import {
  DELIVERY_FEE_CENTS,
  fetchKitchen,
  formatINR,
  replyToDishReview,
  type Dish,
  type PublicDishReview,
} from '../../lib/marketplace';
import { truncateText } from '../../lib/seo';
import { useAuth } from '../auth/authStore';
import { CheckoutModal } from './CheckoutModal';

const MAX_PER_DISH = 20;

function ReviewStars({ value }: { value: number }) {
  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={`${value} out of 5 stars`}
    >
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

/** P9 — route entry; `key={slug}` gives each kitchen a fresh cart. */
export function KitchenDetailPage() {
  const { slug = '' } = useParams();
  return <KitchenView key={slug} slug={slug} />;
}

/** One kitchen: category-grouped menu with quantity steppers, cart + COD checkout. */
function KitchenView({ slug }: { slug: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const user = useAuth((s) => s.user);

  const [cart, setCart] = useState<Record<string, number>>({});
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [reportingReview, setReportingReview] = useState<PublicDishReview | null>(null);

  const kitchenQuery = useQuery({
    queryKey: ['kitchen', slug],
    queryFn: () => fetchKitchen(slug),
    enabled: slug !== '',
  });

  const replyMutation = useMutation({
    mutationFn: ({ id, reply }: { id: string; reply: string }) => replyToDishReview(id, reply),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['kitchen', slug] });
      setReplyingTo(null);
      setReplyText('');
      toast('Reply posted');
    },
    onError: (err) => toast(getErrorMessage(err), 'error'),
  });

  const kitchenForSeo = kitchenQuery.data?.kitchen;
  usePageMeta({
    title: kitchenForSeo
      ? `${kitchenForSeo.name} — Home Cloud Kitchen in ${kitchenForSeo.area} | RecipeHub`
      : 'Home Cloud Kitchen | RecipeHub',
    description: kitchenForSeo
      ? truncateText(
          kitchenForSeo.tagline ||
            `Order fresh homemade food from ${kitchenForSeo.name} in ${kitchenForSeo.area}. Browse the menu, read reviews and order on RecipeHub.`,
        )
      : 'Browse the menu and order fresh homemade food from a home cloud kitchen on RecipeHub.',
    path: `/kitchens/${slug}`,
    image: kitchenForSeo?.imageUrl ?? undefined,
    imageAlt: kitchenForSeo ? `${kitchenForSeo.name} — RecipeHub` : undefined,
    noIndex: kitchenQuery.isError || !kitchenForSeo,
  });

  if (kitchenQuery.isLoading) {
    return (
      <div className="container-page section max-w-5xl space-y-6">
        <Skeleton className="h-44 w-full rounded-card" />
        <Skeleton className="h-72 w-full rounded-card" />
      </div>
    );
  }

  if (kitchenQuery.isError || !kitchenQuery.data) {
    return (
      <div className="container-page section">
        <EmptyState
          icon={<Store className="h-10 w-10" aria-hidden />}
          title="Kitchen not found"
          description="This kitchen may have closed or the link is wrong."
          actionLabel="Browse kitchens"
          onAction={() => navigate('/kitchens')}
        />
      </div>
    );
  }

  const { kitchen, dishes, reviews = [] } = kitchenQuery.data;
  const isOwner = user?.username === kitchen.owner.username;
  const dishById = new Map(dishes.map((dish) => [dish.id, dish]));
  const lines = Object.entries(cart)
    .filter(([, qty]) => qty > 0)
    .map(([dishId, qty]) => ({ dish: dishById.get(dishId), qty }))
    .filter((line): line is { dish: (typeof dishes)[number]; qty: number } => line.dish !== undefined);
  const subtotalCents = lines.reduce((n, l) => n + l.dish.priceCents * l.qty, 0);
  const deliveryFeeCents = lines.length > 0 ? DELIVERY_FEE_CENTS : 0;
  const totalCents = subtotalCents + deliveryFeeCents;

  const categories = new Map<string, Dish[]>();
  for (const dish of dishes) {
    const group = categories.get(dish.category);
    if (group) group.push(dish);
    else categories.set(dish.category, [dish]);
  }

  function setQty(dishId: string, qty: number) {
    setCart((prev) => {
      const next = { ...prev };
      if (qty <= 0) delete next[dishId];
      else next[dishId] = Math.min(MAX_PER_DISH, qty);
      return next;
    });
  }

  function handleCheckout() {
    if (!user) {
      navigate('/login');
      return;
    }
    if (lines.length === 0) return;
    setCheckoutOpen(true);
  }

  function renderDish(dish: Dish) {
    const qty = cart[dish.id] ?? 0;
    const canAdd = kitchen.isOpen;
    return (
      <li key={dish.id} className="flex items-start gap-3 p-4 sm:gap-4 sm:p-5">
        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-sage sm:h-20 sm:w-20">
          {dish.imageUrl ? (
            <img src={dish.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-muted-grey">
              <ChefHat className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden />
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              aria-label={dish.isVeg ? 'Vegetarian' : 'Non-vegetarian'}
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border ${
                dish.isVeg ? 'border-veg' : 'border-terracotta'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${dish.isVeg ? 'bg-veg' : 'bg-terracotta'}`} />
            </span>
            <h4 className="truncate font-semibold text-forest-deep">{dish.name}</h4>
          </div>
          {dish.description && (
            <p className="mt-1 line-clamp-2 text-sm text-muted-grey">{dish.description}</p>
          )}
          <p className="mt-2 text-sm font-semibold text-forest-deep">
            {formatINR(dish.priceCents)}
            <span className="ml-2 text-xs font-normal text-muted-grey">· {dish.prepTimeMin} min</span>
          </p>
          {dish.ratingCount !== undefined && dish.ratingCount > 0 && (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-grey">
              <ReviewStars value={Math.round(dish.ratingAvg ?? 0)} />
              {dish.ratingAvg?.toFixed(1)} · {dish.ratingCount} verified review
              {dish.ratingCount === 1 ? '' : 's'}
            </p>
          )}
        </div>
        <div className="shrink-0 pt-0.5">
          {qty === 0 ? (
            <Button size="sm" variant="outline" disabled={!canAdd} onClick={() => setQty(dish.id, 1)}>
              Add
            </Button>
          ) : (
            <div className="flex items-center gap-1 rounded-full border border-forest/15 bg-card p-1">
              <button
                type="button"
                aria-label={`Remove one ${dish.name}`}
                onClick={() => setQty(dish.id, qty - 1)}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-forest-deep transition-colors hover:bg-tint"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden />
              </button>
              <span className="w-6 text-center text-sm font-semibold text-forest-deep">{qty}</span>
              <button
                type="button"
                aria-label={`Add one ${dish.name}`}
                disabled={qty >= MAX_PER_DISH}
                onClick={() => setQty(dish.id, qty + 1)}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-forest-deep transition-colors hover:bg-tint disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          )}
        </div>
      </li>
    );
  }

  return (
    <>
      <div className="container-page section">
        <Link
          to="/kitchens"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest-deep hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          All kitchens
        </Link>

        {/* Kitchen banner */}
        <header className="mt-4 flex flex-col gap-5 overflow-hidden rounded-card border border-forest/10 bg-card shadow-soft sm:flex-row">
          <div className="relative h-44 shrink-0 bg-sage sm:h-auto sm:w-64">
            {kitchen.imageUrl && (
              <img src={kitchen.imageUrl} alt="" className="h-full w-full object-cover" />
            )}
          </div>
          <div className="flex flex-1 flex-col p-5 sm:py-6 sm:pr-6">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-2xl font-semibold text-forest-deep sm:text-3xl">
                {kitchen.name}
              </h1>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  kitchen.isOpen ? 'bg-tint text-veg' : 'bg-terracotta/10 text-terracotta'
                }`}
              >
                {kitchen.isOpen ? 'Open now' : 'Closed'}
              </span>
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.1em] text-muted-grey">
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {kitchen.area} · by {kitchen.owner.name} (@{kitchen.owner.username})
            </p>
            {kitchen.tagline && (
              <p className="mt-2 text-sm leading-relaxed text-muted-grey">{kitchen.tagline}</p>
            )}
            <p className="mt-auto pt-3 text-sm font-semibold text-forest-deep">
              {kitchen.dishCount} dish{kitchen.dishCount === 1 ? '' : 'es'}
              {kitchen.minPriceCents !== null ? ` · from ${formatINR(kitchen.minPriceCents)}` : ''}
            </p>
          </div>
        </header>

        {!kitchen.isOpen && (
          <div className="mt-6 rounded-card border border-terracotta/30 bg-terracotta/10 px-5 py-3 text-sm font-medium text-terracotta">
            This kitchen is closed right now — come back soon to order.
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_340px] lg:items-start">
          {/* Menu */}
          <div>
            <h2 className="font-heading text-2xl font-semibold text-forest-deep">Menu</h2>
            {dishes.length === 0 ? (
              <div className="mt-4 rounded-card border border-dashed border-forest/15 bg-card px-5 py-8 text-center text-sm text-muted-grey">
                No dishes are available right now — check back soon.
              </div>
            ) : (
              <div className="mt-4 space-y-6">
                {[...categories.entries()].map(([category, categoryDishes]) => (
                  <section key={category}>
                    <h3 className="font-heading text-lg font-semibold text-forest-deep">
                      {category}
                      <span className="ml-2 font-sans text-xs font-normal text-muted-grey">
                        {categoryDishes.length} item{categoryDishes.length === 1 ? '' : 's'}
                      </span>
                    </h3>
                    <ul className="mt-2 divide-y divide-line rounded-card border border-forest/10 bg-card shadow-soft">
                      {categoryDishes.map(renderDish)}
                    </ul>
                  </section>
                ))}
              </div>
            )}

            <section className="mt-10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-2xl font-semibold text-forest-deep">
                  Verified reviews
                </h2>
                <span className="text-xs text-muted-grey">
                  From customers who received their order
                </span>
              </div>
              {reviews.length === 0 ? (
                <div className="mt-4 rounded-card border border-dashed border-forest/15 bg-card px-5 py-8 text-center text-sm text-muted-grey">
                  No dish reviews yet. Only customers with a delivered order can review a dish.
                </div>
              ) : (
                <ul className="mt-4 space-y-4">
                  {reviews.map((review) => (
                    <li
                      key={review.id}
                      className="rounded-card border border-forest/10 bg-card p-5 shadow-soft"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-forest-deep">
                              {review.dishName}
                            </span>
                            <ReviewStars value={review.stars} />
                          </div>
                          <p className="mt-0.5 text-xs text-muted-grey">
                            {review.user.name} (@{review.user.username}) ·{' '}
                            {new Date(review.createdAt).toLocaleDateString('en-GB', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </p>
                        </div>
                        {user && !isOwner && user.username !== review.user.username && (
                          <button
                            type="button"
                            onClick={() => setReportingReview(review)}
                            className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-muted-grey hover:text-terracotta"
                          >
                            <Flag className="h-3.5 w-3.5" aria-hidden /> Report
                          </button>
                        )}
                      </div>
                      {review.comment && (
                        <p className="mt-3 text-sm leading-relaxed text-ink-deep">
                          {review.comment}
                        </p>
                      )}
                      {review.ownerReply && (
                        <div className="mt-3 rounded-xl bg-tint px-4 py-3 text-sm">
                          <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">
                            Response from the kitchen
                          </p>
                          <p className="mt-1 leading-relaxed text-forest-deep">
                            {review.ownerReply}
                          </p>
                        </div>
                      )}
                      {isOwner && (
                        <div className="mt-3">
                          {replyingTo === review.id ? (
                            <div>
                              <textarea
                                rows={3}
                                maxLength={500}
                                value={replyText}
                                onChange={(event) => setReplyText(event.target.value)}
                                placeholder="Reply publicly to this review…"
                                aria-label={`Reply to ${review.user.name}'s review`}
                                className="w-full rounded-xl border border-forest/10 bg-card px-3.5 py-2.5 text-sm text-ink-deep outline-none placeholder:text-muted-grey/70 focus:ring-2 focus:ring-accent-green"
                              />
                              <div className="mt-2 flex gap-2">
                                <Button
                                  size="sm"
                                  loading={replyMutation.isPending}
                                  disabled={replyText.trim().length === 0}
                                  onClick={() =>
                                    replyMutation.mutate({
                                      id: review.id,
                                      reply: replyText.trim(),
                                    })
                                  }
                                >
                                  Post reply
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setReplyingTo(null);
                                    setReplyText('');
                                  }}
                                >
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setReplyingTo(review.id);
                                setReplyText(review.ownerReply ?? '');
                              }}
                              className="cursor-pointer text-xs font-semibold text-accent-green hover:underline"
                            >
                              {review.ownerReply ? 'Edit reply' : 'Reply to review'}
                            </button>
                          )}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Cart + checkout */}
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <div className="rounded-card border border-forest/10 bg-card p-5 shadow-soft">
              <h2 className="font-heading text-xl font-semibold text-forest-deep">Your order</h2>

              {lines.length === 0 ? (
                <p className="mt-3 text-sm text-muted-grey">
                  Your cart is empty — add dishes from the menu.
                </p>
              ) : (
                <>
                  <ul className="mt-4 space-y-2">
                    {lines.map(({ dish, qty }) => (
                      <li key={dish.id} className="flex items-start justify-between gap-3 text-sm">
                        <span className="text-ink-deep">
                          {dish.name} <span className="text-muted-grey">× {qty}</span>
                        </span>
                        <span className="shrink-0 font-medium text-forest-deep">
                          {formatINR(dish.priceCents * qty)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <dl className="mt-4 space-y-1.5 border-t border-line pt-4 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-muted-grey">Subtotal</dt>
                      <dd className="text-ink-deep">{formatINR(subtotalCents)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted-grey">Delivery</dt>
                      <dd className="text-ink-deep">{formatINR(deliveryFeeCents)}</dd>
                    </div>
                    <div className="flex justify-between pt-1 text-base font-semibold text-forest-deep">
                      <dt>Total</dt>
                      <dd>{formatINR(totalCents)}</dd>
                    </div>
                  </dl>

                  <Button
                    className="mt-4 w-full"
                    variant="accent"
                    disabled={!kitchen.isOpen}
                    onClick={handleCheckout}
                  >
                    Proceed to checkout · Cash on delivery
                  </Button>
                  {!user && (
                    <p className="mt-2 text-center text-xs text-muted-grey">
                      You'll be asked to sign in to place the order.
                    </p>
                  )}
                </>
              )}
            </div>
          </aside>
        </div>
      </div>

      {checkoutOpen && (
        <CheckoutModal
          kitchenId={kitchen.id}
          kitchenName={kitchen.name}
          lines={lines}
          subtotalCents={subtotalCents}
          deliveryFeeCents={deliveryFeeCents}
          totalCents={totalCents}
          onClose={() => setCheckoutOpen(false)}
          onPlaced={(order) => navigate(`/orders/${order.id}`)}
        />
      )}

      <ReportModal
        open={reportingReview !== null}
        targetType="DISH_REVIEW"
        targetId={reportingReview?.id ?? ''}
        label="dish review"
        onClose={() => setReportingReview(null)}
      />
    </>
  );
}
