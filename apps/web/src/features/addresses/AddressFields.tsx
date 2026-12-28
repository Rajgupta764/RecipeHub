import { digitsOnly, type DeliveryAddressFields } from '../../lib/address';

const inputCls =
  'mt-1.5 w-full rounded-xl border border-forest/10 bg-card px-3 py-2 text-sm text-ink-deep outline-none placeholder:text-muted-grey/70 focus:ring-2 focus:ring-accent-green disabled:opacity-60';
const labelCls = 'block text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey';

interface AddressFieldsProps {
  value: DeliveryAddressFields;
  onChange: (next: DeliveryAddressFields) => void;
  idPrefix: string;
  disabled?: boolean;
}

/** Reusable structured Indian address inputs shared by checkout + address book. */
export function AddressFields({ value, onChange, idPrefix, disabled }: AddressFieldsProps) {
  const set = <K extends keyof DeliveryAddressFields>(key: K, next: DeliveryAddressFields[K]) =>
    onChange({ ...value, [key]: next });

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label htmlFor={`${idPrefix}-fullName`} className={labelCls}>
          Full name *
        </label>
        <input
          id={`${idPrefix}-fullName`}
          value={value.fullName}
          disabled={disabled}
          onChange={(e) => set('fullName', e.target.value)}
          maxLength={80}
          autoComplete="name"
          placeholder="Who should receive the order?"
          className={inputCls}
        />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-phone`} className={labelCls}>
          Mobile number *
        </label>
        <input
          id={`${idPrefix}-phone`}
          value={value.phone}
          disabled={disabled}
          onChange={(e) => set('phone', digitsOnly(e.target.value, 10))}
          inputMode="numeric"
          maxLength={10}
          autoComplete="tel-national"
          placeholder="10-digit mobile"
          className={inputCls}
        />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-pincode`} className={labelCls}>
          PIN code *
        </label>
        <input
          id={`${idPrefix}-pincode`}
          value={value.pincode}
          disabled={disabled}
          onChange={(e) => set('pincode', digitsOnly(e.target.value, 6))}
          inputMode="numeric"
          maxLength={6}
          autoComplete="postal-code"
          placeholder="6-digit PIN code"
          className={inputCls}
        />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={`${idPrefix}-line1`} className={labelCls}>
          Flat / House / Building *
        </label>
        <input
          id={`${idPrefix}-line1`}
          value={value.line1}
          disabled={disabled}
          onChange={(e) => set('line1', e.target.value)}
          maxLength={150}
          autoComplete="address-line1"
          placeholder="Flat, house no., building, apartment"
          className={inputCls}
        />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={`${idPrefix}-line2`} className={labelCls}>
          Street / Area *
        </label>
        <input
          id={`${idPrefix}-line2`}
          value={value.line2}
          disabled={disabled}
          onChange={(e) => set('line2', e.target.value)}
          maxLength={200}
          autoComplete="address-line2"
          placeholder="Road, locality, sector"
          className={inputCls}
        />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={`${idPrefix}-landmark`} className={labelCls}>
          Landmark (optional)
        </label>
        <input
          id={`${idPrefix}-landmark`}
          value={value.landmark}
          disabled={disabled}
          onChange={(e) => set('landmark', e.target.value)}
          maxLength={100}
          placeholder="Near a metro station, mall or school"
          className={inputCls}
        />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-city`} className={labelCls}>
          City *
        </label>
        <input
          id={`${idPrefix}-city`}
          value={value.city}
          disabled={disabled}
          onChange={(e) => set('city', e.target.value)}
          maxLength={80}
          autoComplete="address-level2"
          placeholder="Bengaluru"
          className={inputCls}
        />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-state`} className={labelCls}>
          State *
        </label>
        <input
          id={`${idPrefix}-state`}
          value={value.state}
          disabled={disabled}
          onChange={(e) => set('state', e.target.value)}
          maxLength={80}
          autoComplete="address-level1"
          placeholder="Karnataka"
          className={inputCls}
        />
      </div>
    </div>
  );
}
