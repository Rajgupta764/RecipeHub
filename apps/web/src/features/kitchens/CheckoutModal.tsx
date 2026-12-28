import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/toastContext';
import {
  EMPTY_ADDRESS,
  addressToText,
  digitsOnly,
  savedAddressToFields,
  validateAddress,
  type DeliveryAddressFields,
} from '../../lib/address';
import { getErrorMessage } from '../../lib/api';
import {
  fetchAddresses,
  fetchPaymentConfig,
  formatINR,
  placeOrder,
  type Dish,
  type OrderView,
  type PaymentMethod,
  type PlaceOrderInput,
} from '../../lib/marketplace';
import { AddressFields } from '../addresses/AddressFields';

interface CheckoutModalProps {
  kitchenId: string;
  kitchenName: string;
  lines: { dish: Dish; qty: number }[];
  subtotalCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  onClose: () => void;
  onPlaced: (order: OrderView) => void;
}

const inputCls =
  'mt-1.5 w-full rounded-xl border border-forest/10 bg-card px-3 py-2 text-sm text-ink-deep outline-none placeholder:text-muted-grey/70 focus:ring-2 focus:ring-accent-green';

/** COD checkout: pick a saved address (or type a new one) + optional kitchen note. */
export function CheckoutModal({
  kitchenId,
  kitchenName,
  lines,
  subtotalCents,
  deliveryFeeCents,
  totalCents,
  onClose,
  onPlaced,
}: CheckoutModalProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newFields, setNewFields] = useState<DeliveryAddressFields>(EMPTY_ADDRESS);
  const [saveNew, setSaveNew] = useState(true);
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [error, setError] = useState<string | null>(null);

  const addressesQuery = useQuery({
    queryKey: ['addresses'],
    queryFn: fetchAddresses,
  });
  const paymentConfigQuery = useQuery({
    queryKey: ['payment-config'],
    queryFn: fetchPaymentConfig,
  });
  const onlineEnabled = paymentConfigQuery.data?.enabled === true;
  const addresses = addressesQuery.data ?? [];

  const defaultSelection =
    addresses.length > 0
      ? (addresses.find((address) => address.isDefault) ?? addresses[0]).id
      : addressesQuery.isSuccess
        ? 'new'
        : '';
  const chosen =
    selectedId !== null &&
    (selectedId === 'new' || addresses.some((address) => address.id === selectedId))
      ? selectedId
      : defaultSelection;

  const place = useMutation({
    mutationFn: (input: PlaceOrderInput) => placeOrder(input),
    onSuccess: (order) => {
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      queryClient.invalidateQueries({ queryKey: ['addresses'] });
      toast(
        order.paymentMethod === 'ONLINE' && order.paymentStatus !== 'PAID'
          ? 'Order placed — complete payment to confirm it'
          : 'Order placed — track it live',
      );
      onClose();
      onPlaced(order);
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (lines.length === 0) {
      setError('Your cart is empty.');
      return;
    }

    let fields: DeliveryAddressFields;
    let saveAddress = false;

    if (chosen === 'new') {
      const problem = validateAddress(newFields);
      if (problem) {
        setError(problem);
        return;
      }
      fields = {
        fullName: newFields.fullName.trim(),
        phone: digitsOnly(newFields.phone, 10),
        pincode: digitsOnly(newFields.pincode, 6),
        line1: newFields.line1.trim(),
        line2: newFields.line2.trim(),
        landmark: newFields.landmark.trim(),
        city: newFields.city.trim(),
        state: newFields.state.trim(),
      };
      saveAddress = saveNew;
    } else {
      const saved = addresses.find((address) => address.id === chosen);
      if (!saved) {
        setError('Choose a delivery address or add a new one.');
        return;
      }
      fields = savedAddressToFields(saved);
    }

    setError(null);
    place.mutate({
      kitchenId,
      items: lines.map((line) => ({ dishId: line.dish.id, quantity: line.qty })),
      fullName: fields.fullName,
      phone: digitsOnly(fields.phone, 10),
      pincode: digitsOnly(fields.pincode, 6),
      line1: fields.line1,
      line2: fields.line2,
      ...(fields.landmark ? { landmark: fields.landmark } : {}),
      city: fields.city,
      state: fields.state,
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(saveAddress ? { saveAddress: true } : {}),
      paymentMethod: onlineEnabled ? paymentMethod : 'COD',
    });
  }

  const canSubmit = chosen !== '';

  return (
    <Modal
      open
      title="Checkout"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="checkout-form" variant="accent" size="sm" loading={place.isPending} disabled={!canSubmit}>
            {onlineEnabled && paymentMethod === 'ONLINE'
              ? `Place order — pay ${formatINR(totalCents)} online`
              : `Place order — ${formatINR(totalCents)} COD`}
          </Button>
        </>
      }
    >
      <form id="checkout-form" onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <p role="alert" className="rounded-xl bg-terracotta/10 px-3 py-2 text-sm text-terracotta">
            {error}
          </p>
        )}

        <div className="rounded-xl bg-tint px-4 py-3 text-sm">
          <p className="font-semibold text-forest-deep">{kitchenName}</p>
          <ul className="mt-1.5 space-y-1 text-ink-deep">
            {lines.map(({ dish, qty }) => (
              <li key={dish.id} className="flex justify-between gap-3">
                <span>
                  {dish.name} <span className="text-muted-grey">× {qty}</span>
                </span>
                <span>{formatINR(dish.priceCents * qty)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-2 space-y-1 border-t border-line pt-2 text-ink-deep">
            <div className="flex justify-between">
              <dt className="text-muted-grey">Subtotal</dt>
              <dd>{formatINR(subtotalCents)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-grey">Delivery</dt>
              <dd>{formatINR(deliveryFeeCents)}</dd>
            </div>
            <div className="flex justify-between font-semibold text-forest-deep">
              <dt>
                Total (
                {onlineEnabled && paymentMethod === 'ONLINE' ? 'pay online' : 'cash on delivery'})
              </dt>
              <dd>{formatINR(totalCents)}</dd>
            </div>
          </dl>
        </div>

        <section>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">
              Delivery address
            </h3>
            <Link
              to="/addresses"
              onClick={onClose}
              className="text-xs font-semibold text-accent-green hover:underline"
            >
              Manage addresses
            </Link>
          </div>

          {addressesQuery.isLoading ? (
            <p className="mt-2 text-sm text-muted-grey">Loading saved addresses…</p>
          ) : (
            <div className="mt-2 space-y-2">
              {addresses.map((address) => {
                const active = chosen === address.id;
                return (
                  <label
                    key={address.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                      active
                        ? 'border-accent-green bg-tint'
                        : 'border-forest/10 bg-card hover:border-forest-deep/30'
                    }`}
                  >
                    <input
                      type="radio"
                      name="checkout-address"
                      value={address.id}
                      checked={active}
                      onChange={() => setSelectedId(address.id)}
                      className="mt-1 h-4 w-4 accent-forest-deep"
                    />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-forest-deep">{address.label}</span>
                        {address.isDefault && (
                          <span className="rounded-full bg-card px-2 py-0.5 text-[11px] font-semibold text-veg">
                            Default
                          </span>
                        )}
                      </span>
                      <span className="mt-1 block text-ink-deep">
                        {address.fullName} · {address.phone}
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-muted-grey">
                        {addressToText(savedAddressToFields(address))}
                      </span>
                    </span>
                  </label>
                );
              })}

              <label
                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors ${
                  chosen === 'new'
                    ? 'border-accent-green bg-tint'
                    : 'border-forest/10 bg-card hover:border-forest-deep/30'
                }`}
              >
                <input
                  type="radio"
                  name="checkout-address"
                  value="new"
                  checked={chosen === 'new'}
                  onChange={() => setSelectedId('new')}
                  className="h-4 w-4 accent-forest-deep"
                />
                <span className="flex items-center gap-1.5 text-sm font-semibold text-forest-deep">
                  {addresses.length === 0 ? (
                    <>
                      <MapPin className="h-4 w-4" aria-hidden />
                      Add a delivery address
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4" aria-hidden />
                      Use a new address
                    </>
                  )}
                </span>
              </label>
            </div>
          )}

          {chosen === 'new' && (
            <div className="mt-4 rounded-xl border border-forest/10 bg-card p-4">
              <AddressFields
                value={newFields}
                onChange={setNewFields}
                idPrefix="checkout"
                disabled={place.isPending}
              />
              <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm text-ink-deep">
                <input
                  type="checkbox"
                  checked={saveNew}
                  onChange={(e) => setSaveNew(e.target.checked)}
                  className="h-4 w-4 accent-forest-deep"
                />
                Save this address to my address book
              </label>
            </div>
          )}
        </section>

        <section>
          <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">
            Payment
          </h3>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                !onlineEnabled || paymentMethod === 'COD'
                  ? 'border-accent-green bg-tint'
                  : 'border-forest/10 bg-card hover:border-forest-deep/30'
              }`}
            >
              <input
                type="radio"
                name="checkout-payment"
                value="COD"
                checked={!onlineEnabled || paymentMethod === 'COD'}
                onChange={() => setPaymentMethod('COD')}
                disabled={place.isPending}
                className="mt-1 h-4 w-4 accent-forest-deep"
              />
              <span className="text-sm">
                <span className="block font-semibold text-forest-deep">Cash on delivery</span>
                <span className="mt-0.5 block text-xs text-muted-grey">
                  Pay cash when your order arrives.
                </span>
              </span>
            </label>
            {onlineEnabled && (
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                  paymentMethod === 'ONLINE'
                    ? 'border-accent-green bg-tint'
                    : 'border-forest/10 bg-card hover:border-forest-deep/30'
                }`}
              >
                <input
                  type="radio"
                  name="checkout-payment"
                  value="ONLINE"
                  checked={paymentMethod === 'ONLINE'}
                  onChange={() => setPaymentMethod('ONLINE')}
                  disabled={place.isPending}
                  className="mt-1 h-4 w-4 accent-forest-deep"
                />
                <span className="text-sm">
                  <span className="block font-semibold text-forest-deep">Pay online</span>
                  <span className="mt-0.5 block text-xs text-muted-grey">
                    UPI, cards and netbanking via Razorpay.
                  </span>
                </span>
              </label>
            )}
          </div>
        </section>

        <div>
          <label
            htmlFor="checkout-note"
            className="block text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey"
          >
            Note for the kitchen (optional)
          </label>
          <input
            id="checkout-note"
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Less spicy, extra onions…"
            className={inputCls}
          />
        </div>

        <p className="text-xs text-muted-grey">
          {onlineEnabled && paymentMethod === 'ONLINE'
            ? 'After placing the order, complete the Razorpay payment from the order page. The kitchen accepts paid orders.'
            : "Pay cash when your order arrives. You'll be able to track every status update live."}
        </p>
      </form>
    </Modal>
  );
}
