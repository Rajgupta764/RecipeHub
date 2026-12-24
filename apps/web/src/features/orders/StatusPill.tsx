import { STATUS_LABELS, type OrderStatus } from '../../lib/marketplace';

/** Small coloured status chip used by order lists, tracking and the dashboard. */
export function StatusPill({ status }: { status: OrderStatus }) {
  const tone =
    status === 'DELIVERED'
      ? 'bg-veg text-white'
      : status === 'CANCELLED'
        ? 'border border-terracotta/30 bg-card text-terracotta'
        : 'border border-forest/10 bg-tint text-forest-deep';
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-semibold ${tone}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
