import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, Pencil, Plus, Power, ReceiptText, Store } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Skeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/toastContext';
import { getErrorMessage } from '../../lib/api';
import {
  fetchKitchenOrders,
  fetchMyKitchens,
  formatINR,
  formatOrderTime,
  KITCHEN_STATUS_LABELS,
  STATUS_ACTIONS,
  STATUS_LABELS,
  updateKitchen,
  updateOrderStatus,
  type ManagedKitchen,
  type OrderStatus,
} from '../../lib/marketplace';
import { OrderAddress } from '../orders/OrderAddress';
import { StatusPill } from '../orders/StatusPill';
import { DishManager } from './DishManager';
import { OpenKitchenModal } from './OpenKitchenModal';

/** P9 �?" owner dashboard: kitchens + open/close + menu manager + incoming orders. */
export function KitchenDashboardPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [expandedKitchenId, setExpandedKitchenId] = useState<string | null>(null);
  const [openKitchenModal, setOpenKitchenModal] = useState(false);
  const [editingKitchen, setEditingKitchen] = useState<ManagedKitchen | null>(null);

  const kitchensQuery = useQuery({ queryKey: ['my-kitchens'], queryFn: fetchMyKitchens });
  const ordersQuery = useQuery({
    queryKey: ['kitchen-orders'],
    queryFn: fetchKitchenOrders,
    refetchInterval: 10_000,
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: OrderStatus }) =>
      updateOrderStatus(id, status),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] });
      queryClient.setQueryData(['order', updated.id], updated);
      toast(`Order ${STATUS_LABELS[updated.status].toLowerCase()}`);
    },
    onError: (err) => {
      toast(getErrorMessage(err), 'error');
      queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] });
    },
  });

  const kitchenMutation = useMutation({
    mutationFn: ({ id, isOpen }: { id: string; isOpen: boolean }) => updateKitchen(id, { isOpen }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['my-kitchens'] });
      queryClient.invalidateQueries({ queryKey: ['admin-kitchens'] });
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
      queryClient.invalidateQueries({ queryKey: ['kitchens'] });
      queryClient.invalidateQueries({ queryKey: ['kitchen'] });
      toast(`${updated.name} is now ${updated.isOpen ? 'open' : 'closed'}`);
    },
    onError: (err) => {
      toast(getErrorMessage(err), 'error');
      queryClient.invalidateQueries({ queryKey: ['my-kitchens'] });
    },
  });

  const kitchens = kitchensQuery.data ?? [];
  const orders = ordersQuery.data ?? [];
  const loading = kitchensQuery.isLoading || ordersQuery.isLoading;

  return (
    <>
      <PageHeader
        eyebrow="Owner dashboard"
        title={
          <>
            Your kitchen, <span className="italic text-accent-green">live</span>
          </>
        }
        description="Open or close your kitchen once approved, manage dishes and push orders through preparation and delivery — customers see every step instantly."
        crumbs={[{ label: 'Kitchen dashboard' }]}
      />

      <div className="container-page section">
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-24 w-full rounded-card" />
            <Skeleton className="h-40 w-full rounded-card" />
            <Skeleton className="h-40 w-full rounded-card" />
          </div>
        ) : kitchensQuery.isError || ordersQuery.isError ? (
          <EmptyState
            icon={<Store className="h-10 w-10" aria-hidden />}
            title="Couldn't load your dashboard"
            description="Something went wrong fetching your kitchens — try again."
            actionLabel="Retry"
            onAction={() => {
              kitchensQuery.refetch();
              ordersQuery.refetch();
            }}
          />
        ) : kitchens.length === 0 ? (
          <EmptyState
            icon={<Store className="h-10 w-10" aria-hidden />}
            title="Open your cloud kitchen"
            description="Create your kitchen profile and dishes; an admin reviews and approves it before it goes live."
            actionLabel="Open a kitchen"
            onAction={() => setOpenKitchenModal(true)}
          />
        ) : (
          <div className="space-y-10">
            {/* My kitchens */}
            <section>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-2xl font-semibold text-forest-deep">My kitchens</h2>
                <Button size="sm" variant="outline" onClick={() => setOpenKitchenModal(true)}>
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                  Open another kitchen
                </Button>
              </div>
              <div className="mt-4 space-y-4">
                {kitchens.map((kitchen) => {
                  const expanded = expandedKitchenId === kitchen.id;
                  const toggling =
                    kitchenMutation.isPending && kitchenMutation.variables?.id === kitchen.id;
                  const approved = kitchen.status === 'APPROVED';
                  const statusLabel = approved
                    ? kitchen.isOpen
                      ? 'Open'
                      : 'Closed'
                    : KITCHEN_STATUS_LABELS[kitchen.status];
                  return (
                    <div key={kitchen.id}>
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-forest/10 bg-card p-5 shadow-soft">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-heading text-lg font-semibold text-forest-deep">
                              {kitchen.name}
                            </h3>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                approved
                                  ? kitchen.isOpen
                                    ? 'bg-tint text-veg'
                                    : 'bg-terracotta/10 text-terracotta'
                                  : kitchen.status === 'PENDING'
                                    ? 'bg-sage text-forest-deep'
                                    : 'bg-terracotta/10 text-terracotta'
                              }`}
                            >
                              {statusLabel}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-muted-grey">
                            {kitchen.area} · {kitchen.dishes.length} dish
                            {kitchen.dishes.length === 1 ? '' : 'es'}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {approved ? (
                            <Button
                              size="sm"
                              variant={kitchen.isOpen ? 'outline' : 'primary'}
                              loading={toggling}
                              onClick={() =>
                                kitchenMutation.mutate({
                                  id: kitchen.id,
                                  isOpen: !kitchen.isOpen,
                                })
                              }
                            >
                              <Power className="h-3.5 w-3.5" aria-hidden />
                              {kitchen.isOpen ? 'Close kitchen' : 'Open kitchen'}
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant={kitchen.status === 'REJECTED' ? 'primary' : 'outline'}
                              onClick={() => setEditingKitchen(kitchen)}
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden />
                              {kitchen.status === 'REJECTED' ? 'Update & resubmit' : 'Edit profile'}
                            </Button>
                          )}
                          {approved && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setEditingKitchen(kitchen)}
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden />
                              Edit profile
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setExpandedKitchenId(expanded ? null : kitchen.id)
                            }
                          >
                            {expanded ? (
                              <ChevronUp className="h-3.5 w-3.5" aria-hidden />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                            )}
                            {expanded ? 'Hide menu' : 'Manage menu'}
                          </Button>
                          {approved && (
                            <Link
                              to={`/kitchens/${kitchen.slug}`}
                              className="text-sm font-semibold text-accent-green hover:underline"
                            >
                              View menu →
                            </Link>
                          )}
                        </div>
                      </div>
                      {kitchen.status === 'PENDING' && (
                        <p className="mt-2 rounded-xl bg-tint px-3 py-2 text-xs text-forest-deep">
                          Waiting for admin review. You can prepare your menu while you wait;
                          your kitchen goes live once approved.
                        </p>
                      )}
                      {kitchen.status === 'REJECTED' && (
                        <p className="mt-2 rounded-xl bg-terracotta/10 px-3 py-2 text-xs text-terracotta">
                          Changes requested
                          {kitchen.reviewNote ? `: ${kitchen.reviewNote}` : '.'} Update your
                          profile to resubmit it for review.
                        </p>
                      )}
                      {expanded && <DishManager kitchen={kitchen} />}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Incoming orders */}
            <section>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-2xl font-semibold text-forest-deep">Incoming orders</h2>
                <span className="text-xs text-muted-grey">Refreshes every 10 seconds</span>
              </div>

              {orders.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    icon={<ReceiptText className="h-10 w-10" aria-hidden />}
                    title="No orders yet"
                    description="When a customer orders from your kitchen it lands here automatically."
                  />
                </div>
              ) : (
                <ul className="mt-4 space-y-4">
                  {orders.map((order) => (
                    <li
                      key={order.id}
                      className="rounded-card border border-forest/10 bg-card p-5 shadow-soft"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="font-semibold text-forest-deep">
                            {order.customer.name}{' '}
                            <span className="font-normal text-muted-grey">
                              @{order.customer.username}
                            </span>
                          </h3>
                          <p className="mt-0.5 text-xs text-muted-grey">
                            {order.kitchen.name} · placed {formatOrderTime(order.placedAt)}
                          </p>
                        </div>
                        <StatusPill status={order.status} />
                      </div>

                      <ul className="mt-3 space-y-1 text-sm text-ink-deep">
                        {order.items.map((item) => (
                          <li key={item.id}>
                            {item.name} <span className="text-muted-grey">× {item.quantity}</span>
                          </li>
                        ))}
                      </ul>

                      <OrderAddress order={order} />

                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <span className="mr-2 text-sm font-semibold text-forest-deep">
                          {formatINR(order.totalCents)} · COD
                        </span>
                        {order.nextStatuses.map((next) => (
                          <Button
                            key={next}
                            size="sm"
                            variant={next === 'CANCELLED' ? 'outline' : 'primary'}
                            loading={
                              statusMutation.isPending &&
                              statusMutation.variables?.id === order.id &&
                              statusMutation.variables?.status === next
                            }
                            onClick={() => statusMutation.mutate({ id: order.id, status: next })}
                          >
                            {next === 'CANCELLED' ? 'Reject order' : STATUS_ACTIONS[next]}
                          </Button>
                        ))}
                        <Link
                          to={`/orders/${order.id}`}
                          className="ml-auto text-sm font-semibold text-accent-green hover:underline"
                        >
                          Open order →
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>
      {openKitchenModal && <OpenKitchenModal onClose={() => setOpenKitchenModal(false)} />}
      {editingKitchen && (
        <OpenKitchenModal
          kitchen={editingKitchen}
          onClose={() => setEditingKitchen(null)}
        />
      )}
    </>
  );
}
