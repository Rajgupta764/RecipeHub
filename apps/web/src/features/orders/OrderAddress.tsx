import type { OrderView } from '../../lib/marketplace';

/** Structured delivery snapshot + kitchen note shown on dashboard/admin order cards. */
export function OrderAddress({ order }: { order: OrderView }) {
  const address = order.deliveryAddress;
  const cityLine = [address.city, address.state].filter(Boolean).join(', ');
  return (
    <div className="mt-3 space-y-1 rounded-xl bg-tint px-4 py-3 text-sm">
      <p className="text-ink-deep">
        <span className="font-semibold">Deliver to:</span> {address.fullName}
        {address.phone ? ` · ${address.phone}` : ''}
      </p>
      <p className="text-ink-deep">{[address.line1, address.line2].filter(Boolean).join(', ')}</p>
      {address.landmark && (
        <p className="text-ink-deep">
          <span className="font-semibold">Landmark:</span> {address.landmark}
        </p>
      )}
      {(cityLine || address.pincode) && (
        <p className="text-ink-deep">
          {cityLine}
          {cityLine && address.pincode ? ' — ' : ''}
          {address.pincode ?? ''}
        </p>
      )}
      {order.note && (
        <p className="text-ink-deep">
          <span className="font-semibold">Note:</span> {order.note}
        </p>
      )}
    </div>
  );
}
