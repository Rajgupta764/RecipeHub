import { useQuery } from '@tanstack/react-query';
import { ReceiptText } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Skeleton } from '../../components/ui/Skeleton';
import { fetchMyOrders, formatINR, formatOrderTime } from '../../lib/marketplace';
import { StatusPill } from './StatusPill';

/** P9 — my orders list (polls gently so status changes show up). */
export function OrdersPage() {
  const navigate = useNavigate();
  const ordersQuery = useQuery({
    queryKey: ['my-orders'],
    queryFn: fetchMyOrders,
    refetchInterval: 15_000,
  });

  return (
    <>
      <PageHeader
        eyebrow="My orders"
        title={
          <>
            Your <span className="italic text-accent-green">orders</span>
          </>
        }
        description="Everything you've ordered from cloud kitchens — tap an order to track it live."
        crumbs={[{ label: 'My orders' }]}
      />

      <div className="container-page section max-w-4xl">
        {ordersQuery.isLoading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-28 w-full rounded-card" />
            ))}
          </div>
        ) : ordersQuery.isError ? (
          <EmptyState
            icon={<ReceiptText className="h-10 w-10" aria-hidden />}
            title="Couldn't load your orders"
            description="Something went wrong fetching your orders — try again."
            actionLabel="Retry"
            onAction={() => ordersQuery.refetch()}
          />
        ) : (ordersQuery.data ?? []).length === 0 ? (
          <EmptyState
            icon={<ReceiptText className="h-10 w-10" aria-hidden />}
            title="No orders yet"
            description="Hungry? Browse the cloud kitchens and place your first cash-on-delivery order."
            actionLabel="Browse kitchens"
            onAction={() => navigate('/kitchens')}
          />
        ) : (
          <ul className="space-y-4">
            {(ordersQuery.data ?? []).map((order) => (
              <li key={order.id}>
                <Link
                  to={`/orders/${order.id}`}
                  className="group block rounded-card border border-forest/10 bg-card p-5 shadow-soft transition-shadow hover:shadow-chip"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-heading text-lg font-semibold text-forest-deep">
                        {order.kitchen.name}
                      </h2>
                      <p className="mt-0.5 text-xs text-muted-grey">
                        {order.kitchen.area} · placed {formatOrderTime(order.placedAt)}
                      </p>
                    </div>
                    <StatusPill status={order.status} />
                  </div>
                  <p className="mt-3 truncate text-sm text-ink-deep">
                    {order.items.map((item) => `${item.name} × ${item.quantity}`).join(' · ')}
                  </p>
                  <div className="mt-3 flex items-center justify-between text-sm">
                    <span className="font-semibold text-forest-deep">{formatINR(order.totalCents)}</span>
                    <span className="font-semibold text-accent-green group-hover:underline">
                      Track order →
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
