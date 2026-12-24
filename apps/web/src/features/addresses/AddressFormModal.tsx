import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/toastContext';
import { getErrorMessage } from '../../lib/api';
import {
  EMPTY_ADDRESS,
  savedAddressToFields,
  validateAddress,
  type DeliveryAddressFields,
} from '../../lib/address';
import {
  createAddress,
  updateAddress,
  type AddressInput,
  type SavedAddress,
} from '../../lib/marketplace';
import { AddressFields } from './AddressFields';

interface AddressFormModalProps {
  address: SavedAddress | null;
  onClose: () => void;
}

const inputCls =
  'mt-1.5 w-full rounded-xl border border-forest/10 bg-card px-3 py-2 text-sm text-ink-deep outline-none placeholder:text-muted-grey/70 focus:ring-2 focus:ring-accent-green';

export function AddressFormModal({ address, onClose }: AddressFormModalProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [label, setLabel] = useState(address?.label ?? 'Home');
  const [fields, setFields] = useState<DeliveryAddressFields>(() =>
    address ? savedAddressToFields(address) : EMPTY_ADDRESS,
  );
  const [isDefault, setIsDefault] = useState(address?.isDefault ?? false);
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () => {
      const payload: AddressInput & { label: string; isDefault: boolean } = {
        fullName: fields.fullName.trim(),
        phone: fields.phone.trim(),
        pincode: fields.pincode.trim(),
        line1: fields.line1.trim(),
        line2: fields.line2.trim(),
        ...(fields.landmark.trim() ? { landmark: fields.landmark.trim() } : {}),
        city: fields.city.trim(),
        state: fields.state.trim(),
        label: label.trim() || 'Home',
        isDefault,
      };
      return address ? updateAddress(address.id, payload) : createAddress(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['addresses'] });
      toast(address ? 'Address updated' : 'Address saved');
      onClose();
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const problem = validateAddress(fields);
    if (problem) {
      setError(problem);
      return;
    }
    if (label.trim().length > 30) {
      setError('Label must be 30 characters or fewer.');
      return;
    }
    setError(null);
    save.mutate();
  }

  return (
    <Modal
      open
      title={address ? 'Edit address' : 'Add a new address'}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="address-form" size="sm" loading={save.isPending}>
            {address ? 'Save changes' : 'Save address'}
          </Button>
        </>
      }
    >
      <form id="address-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <p role="alert" className="rounded-xl bg-terracotta/10 px-3 py-2 text-sm text-terracotta">
            {error}
          </p>
        )}
        <div>
          <label
            htmlFor="address-label"
            className="block text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey"
          >
            Save as
          </label>
          <input
            id="address-label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={30}
            list="address-label-suggestions"
            placeholder="Home / Work / Other"
            className={inputCls}
          />
          <datalist id="address-label-suggestions">
            <option value="Home" />
            <option value="Work" />
            <option value="Other" />
          </datalist>
        </div>

        <AddressFields value={fields} onChange={setFields} idPrefix="address-modal" disabled={save.isPending} />

        <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-deep">
          <input
            type="checkbox"
            checked={isDefault}
            onChange={(e) => setIsDefault(e.target.checked)}
            className="h-4 w-4 accent-forest-deep"
          />
          Make this my default address
        </label>
      </form>
    </Modal>
  );
}
