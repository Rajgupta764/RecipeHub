import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, LoaderCircle, XCircle } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Skeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/toastContext';
import { getErrorMessage } from '../../lib/api';
import {
  fetchOrder,
  formatINR,
  formatOrderTime,
  initiateOrderPayment,
  STATUS_ACTIONS,
  STATUS_FLOW,
  STATUS_LABELS,
  updateOrderStatus,
  verifyOrderPayment,
  type OrderStatus,
  type OrderStatusHistoryEntry,
} from '../../lib/marketplace';
import { openRazorpayCheckout } from '../../lib/razorpay';
import { useAuth } from '../auth/authStore';
import { OrderReviews } from './OrderReviews';
import { StatusPill } from './StatusPill';

function shortTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function OrderStepper({
  status,
  history,
}: {
  status: OrderStatus;
  history: OrderStatusHistoryEntry[];
}) {
  const currentIndex = STATUS_FLOW.indexOf(status);
  const timestamps = new Map<OrderStatus, string>();
  for (const entry of history) timestamps.set(entry.status, entry.at);

  return (
    <ol className="flex items-start">
      {STATUS_FLOW.map((step, i) => {
        const reached = i <= currentIndex;
        const current = i === currentIndex;
        const at = timestamps.get(step);
        return (
          <li key={step} className="relative flex flex-1 flex-col items-center text-center">
            {i > 0 && (
              <span
                aria-hidden
                className={`absolute right-1/2 top-[11px] h-0.5 w-full ${
                  reached ? 'bg-forest-deep' : 'bg-line'
                }`}
              />
            )}
            <span
              className={`relative z-10 flex h-6 w-6 items-center justify-center rounded-full border ${
                reached ? 'border-forest-deep bg-forest-deep text-white' : 'border-line bg-card'
              } ${current ? 'ring-4 ring-forest-deep/15' : ''}`}
            >
              {reached && <Check className="h-3.5 w-3.5" aria-hidden />}
            </span>
            <span
              className={`mt-2 text-[11px] leading-tight sm:text-xs ${
                reached ? 'font-semibold text-forest-deep' : 'text-muted-grey'
              }`}
            >
              {STATUS_LABELS[step]}
            </span>
            {reached && at && (
              <span className="mt-0.5 text-[10px] text-muted-grey">{shortTime(at)}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** P9 — order tracking: status stepper with timeline (10 s polling) + role actions. */
export function OrderDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const user = useAuth((s) => s.user);

  const orderQuery = useQuery({
    queryKey: ['order', id],
    queryFn: () => fetchOrder(id),
    enabled: id !== '',
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === 'DELIVERED' || status === 'CANCELLED' ? false : 10_000;
    },
  });

  const statusMutation = useMutation({
    mutationFn: (status: OrderStatus) => updateOrderStatus(id, status),
    onSuccess: (updated) => {
      queryClient.setQueryData(['order', id], updated);
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      toast(`Order ${STATUS_LABELS[updated.status].toLowerCase()}`);
    },
    onError: (err) => {
      toast(getErrorMessage(err), 'error');
      queryClient.invalidateQueries({ queryKey: ['order', id] });
    },
  });

  const order = orderQuery.data;

  const paymentMutation = useMutation({
    mutationFn: async () => {
      if (!order) throw new Error('Order not found');
      const payment = await initiateOrderPayment(order.id);
      const checkout = await openRazorpayCheckout(payment, {
        name: order.deliveryAddress.fullName,
        contact: order.deliveryAddress.phone ?? undefined,
      });
      if (!checkout) return null;
      return verifyOrderPayment(order.id, {
        razorpayOrderId: checkout.razorpay_order_id,
        razorpayPaymentId: checkout.razorpay_payment_id,
        razorpaySignature: checkout.razorpay_signature,
      });
    },
    onSuccess: (result) => {
      if (!result) {
        toast('Payment cancelled — you can retry from this page');
        return;
      }
      queryClient.invalidateQueries({ queryKey: ['order', id] });
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      toast('Payment successful — order confirmed');
    },
    onError: (err) => {
      toast(getErrorMessage(err), 'error');
      queryClient.invalidateQueries({ queryKey: ['order', id] });
    },
  });

  const isOwner = order !== undefined && user?.username === order.kitchen.ownerUsername;
  const isAdmin = user?.role === 'ADMIN';
  const isCustomer = order !== undefined && user?.username === order.customer.username;
  const canManage = isAdmin || isOwner;
  const backTo = isAdmin ? '/admin' : isOwner ? '/kitchen' : '/orders';
  const backLabel = isAdmin ? 'Admin panel' : isOwner ? 'Kitchen dashboard' : 'My orders';

  if (orderQuery.isLoading) {
    return (
      <div className="container-page section max-w-4xl space-y-4">
        <Skeleton className="h-24 w-full rounded-card" />
        <Skeleton className="h-64 w-full rounded-card" />
      </div>
    );
  }

  if (orderQuery.isError || !order) {
    return (
      <div className="container-page section">
        <EmptyState
          icon={<XCircle className="h-10 w-10" aria-hidden />}
          title="Order not found"
          description="This order doesn't exist, or it belongs to another account."
          actionLabel="Back to my orders"
          onAction={() => navigate('/orders')}
        />
      </div>
    );
  }

  const active = order.status !== 'DELIVERED' && order.status !== 'CANCELLED';
  const address = order.deliveryAddress;
  const cityLine = [address.city, address.state].filter(Boolean).join(', ');
  const cancelledAt = order.history.find((entry) => entry.status === 'CANCELLED')?.at;
  const paymentLabel =
    order.paymentMethod === 'ONLINE'
      ? order.paymentStatus === 'PAID'
        ? 'paid online'
        : 'online payment pending'
      : 'cash on delivery';
  const canPay =
    isCustomer &&
    order.paymentMethod === 'ONLINE' &&
    order.paymentStatus !== 'PAID' &&
    order.status === 'PLACED';

  return (
    <>
      <PageHeader
        eyebrow={canManage ? 'Order management' : 'Order tracking'}
        title={
          <>
            {canManage ? 'Order from ' : 'Your order from '}
            <span className="italic text-accent-green">{order.kitchen.name}</span>
          </>
        }
        description={`Placed ${formatOrderTime(order.placedAt)} · ${paymentLabel} · ${formatINR(
          order.totalCents,
        )}`}
        crumbs={[{ label: 'Orders', to: isAdmin ? '/admin' : isOwner ? '/kitchen' : '/orders' }, { label: 'Order' }]}
      />

      <div className="container-page section grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
        <div className="space-y-6">
          <Link
            to={backTo}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest-deep hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            {backLabel}
          </Link>

          <div className="rounded-card border border-forest/10 bg-card p-6 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-heading text-xl font-semibold text-forest-deep">Status</h2>
              <div className="flex items-center gap-2">
                {active && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-grey">
                    <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden />
                    Live · refreshes every 10s
                  </span>
                )}
                <StatusPill status={order.status} />
              </div>
            </div>

            <div className="mt-6">
              {order.status === 'CANCELLED' ? (
                <div className="flex items-start gap-3 rounded-xl bg-terracotta/10 px-4 py-3 text-sm text-terracotta">
                  <XCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
                  <div>
                    <p className="font-semibold">This order was cancelled.</p>
                    <p className="mt-0.5">
                      {order.paymentMethod === 'ONLINE' && order.paymentStatus === 'PAID'
                        ? 'Your online payment was received — contact support for a refund.'
                        : 'No payment was collected.'}
                      {cancelledAt ? ` Cancelled ${formatOrderTime(cancelledAt)}.` : ''}
                    </p>
                  </div>
                </div>
              ) : (
                <OrderStepper status={order.status} history={order.history} />
              )}
            </div>

            {canPay && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-tint px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-forest-deep">
                    Complete your online payment
                  </p>
                  <p className="mt-0.5 text-xs text-muted-grey">
                    The kitchen can accept your order once payment succeeds.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="accent"
                  loading={paymentMutation.isPending}
                  onClick={() => paymentMutation.mutate()}
                >
                  Pay now · {formatINR(order.totalCents)}
                </Button>
              </div>
            )}

            {order.paymentMethod === 'ONLINE' &&
              order.paymentStatus !== 'PAID' &&
              order.status === 'PLACED' &&
              canManage && (
                <p className="mt-4 rounded-xl bg-terracotta/10 px-4 py-2.5 text-xs text-terracotta">
                  Payment is pending. The order can be accepted after the customer completes payment.
                </p>
              )}

            {order.nextStatuses.length > 0 && (
              <div className="mt-6 flex flex-wrap gap-3 border-t border-line pt-5">
                {order.nextStatuses.map((next) => (
                  <Button
                    key={next}
                    size="sm"
                    variant={next === 'CANCELLED' ? 'outline' : 'primary'}
                    loading={statusMutation.isPending && statusMutation.variables === next}
                    onClick={() => statusMutation.mutate(next)}
                  >
                    {next === 'CANCELLED' && isOwner ? 'Reject order' : STATUS_ACTIONS[next]}
                  </Button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-card border border-forest/10 bg-card p-6 shadow-soft">
            <h2 className="font-heading text-xl font-semibold text-forest-deep">Items</h2>
            <ul className="mt-4 divide-y divide-line">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="text-ink-deep">
                    {item.name} <span className="text-muted-grey">× {item.quantity}</span>
                  </span>
                  <span className="font-medium text-forest-deep">
                    {formatINR(item.priceCents * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-1.5 border-t border-line pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-grey">Subtotal</dt>
                <dd className="text-ink-deep">{formatINR(order.subtotalCents)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-grey">Delivery</dt>
                <dd className="text-ink-deep">{formatINR(order.deliveryFeeCents)}</dd>
              </div>
              <div className="flex justify-between pt-1 text-base font-semibold text-forest-deep">
                <dt>Total ({paymentLabel})</dt>
                <dd>{formatINR(order.totalCents)}</dd>
              </div>
            </dl>
          </div>

          {(isCustomer || (order.reviews?.length ?? 0) > 0) && (
            <OrderReviews
              orderId={order.id}
              items={order.items}
              reviews={order.reviews ?? []}
              canReview={isCustomer && order.status === 'DELIVERED'}
            />
          )}
        </div>

        <aside className="space-y-5 rounded-card border border-forest/10 bg-card p-6 shadow-soft">
          <h2 className="font-heading text-xl font-semibold text-forest-deep">Delivery details</h2>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">Kitchen</p>
            <Link
              to={`/kitchens/${order.kitchen.slug}`}
              className="mt-1 block text-sm font-medium text-forest-deep hover:underline"
            >
              {order.kitchen.name}
            </Link>
            <p className="text-xs text-muted-grey">
              {order.kitchen.area} · @{order.kitchen.ownerUsername}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">
              Delivery address
            </p>
            <div className="mt-1 space-y-0.5 text-sm leading-relaxed text-ink-deep">
              <p className="font-semibold">{address.fullName}</p>
              {address.phone && <p className="text-muted-grey">Phone: {address.phone}</p>}
              <p>{address.line1}</p>
              {address.line2 && <p>{address.line2}</p>}
              {address.landmark && <p className="text-muted-grey">Landmark: {address.landmark}</p>}
              {(cityLine || address.pincode) && (
                <p>
                  {cityLine}
                  {cityLine && address.pincode ? ' — ' : ''}
                  {address.pincode ?? ''}
                </p>
              )}
            </div>
          </div>
          {order.note && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">Note</p>
              <p className="mt-1 text-sm leading-relaxed text-ink-deep">{order.note}</p>
            </div>
          )}
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">Ordered by</p>
            <p className="mt-1 text-sm text-ink-deep">
              {order.customer.name} <span className="text-muted-grey">@{order.customer.username}</span>
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">
              Status timeline
            </p>
            <ol className="mt-2 space-y-2.5 border-l border-line pl-3.5">
              {order.history.map((entry, index) => (
                <li key={`${entry.status}-${entry.at}-${index}`} className="relative text-sm">
                  <span
                    aria-hidden
                    className={`absolute -left-[19px] top-1.5 h-2 w-2 rounded-full ${
                      entry.status === 'CANCELLED'
                        ? 'bg-terracotta'
                        : index === order.history.length - 1
                          ? 'bg-forest-deep'
                          : 'bg-sand'
                    }`}
                  />
                  <p className="font-semibold text-forest-deep">{STATUS_LABELS[entry.status]}</p>
                  <p className="text-xs text-muted-grey">{formatOrderTime(entry.at)}</p>
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </>
  );
}
