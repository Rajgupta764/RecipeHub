import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Skeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/toastContext';
import { getErrorMessage } from '../../lib/api';
import {
  deleteAddress,
  fetchAddresses,
  updateAddress,
  type SavedAddress,
} from '../../lib/marketplace';
import { AddressFormModal } from './AddressFormModal';

/** Saved delivery addresses: add, edit, set default or remove. */
export function AddressesPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SavedAddress | null>(null);

  const addressesQuery = useQuery({ queryKey: ['addresses'], queryFn: fetchAddresses });
  const addresses = addressesQuery.data ?? [];

  const makeDefault = useMutation({
    mutationFn: (id: string) => updateAddress(id, { isDefault: true }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['addresses'] });
      toast('Default address updated');
    },
    onError: (err) => toast(getErrorMessage(err), 'error'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteAddress(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['addresses'] });
      toast('Address removed');
    },
    onError: (err) => toast(getErrorMessage(err), 'error'),
  });

  function openAdd() {
    setEditing(null);
    setModalOpen(true);
  }

  function openEdit(address: SavedAddress) {
    setEditing(address);
    setModalOpen(true);
  }

  function handleDelete(address: SavedAddress) {
    if (window.confirm(`Delete the “${address.label}” address?`)) {
      remove.mutate(address.id);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Address book"
        title={
          <>
            Saved <span className="italic text-accent-green">delivery addresses</span>
          </>
        }
        description="Keep your home, work and other addresses ready for one-tap checkout."
        crumbs={[{ label: 'Saved addresses' }]}
      />

      <div className="container-page section max-w-4xl">
        <div className="mb-5 flex justify-end">
          <Button size="sm" onClick={openAdd}>
            <Plus className="h-4 w-4" aria-hidden />
            Add address
          </Button>
        </div>

        {addressesQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {Array.from({ length: 2 }, (_, i) => (
              <Skeleton key={i} className="h-48 w-full rounded-card" />
            ))}
          </div>
        ) : addressesQuery.isError ? (
          <EmptyState
            icon={<MapPin className="h-10 w-10" aria-hidden />}
            title="Couldn't load your addresses"
            description="Something went wrong fetching your address book — try again."
            actionLabel="Retry"
            onAction={() => addressesQuery.refetch()}
          />
        ) : addresses.length === 0 ? (
          <EmptyState
            icon={<MapPin className="h-10 w-10" aria-hidden />}
            title="No saved addresses yet"
            description="Add an address once and reuse it at checkout — or save one automatically when you place an order."
            actionLabel="Add your first address"
            onAction={openAdd}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {addresses.map((address) => (
              <article
                key={address.id}
                className="flex flex-col rounded-card border border-forest/10 bg-card p-5 shadow-soft"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-heading text-lg font-semibold text-forest-deep">
                      {address.label}
                    </h2>
                    {address.isDefault && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-tint px-2.5 py-0.5 text-xs font-semibold text-veg">
                        <Star className="h-3 w-3 fill-current" aria-hidden />
                        Default
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Edit ${address.label} address`}
                      onClick={() => openEdit(address)}
                      className="cursor-pointer rounded-full p-2 text-muted-grey transition-colors hover:bg-tint hover:text-forest-deep"
                    >
                      <Pencil className="h-4 w-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${address.label} address`}
                      onClick={() => handleDelete(address)}
                      disabled={remove.isPending}
                      className="cursor-pointer rounded-full p-2 text-muted-grey transition-colors hover:bg-terracotta/10 hover:text-terracotta disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                </div>

                <div className="mt-3 space-y-1 text-sm leading-relaxed text-ink-deep">
                  <p className="font-semibold">{address.fullName}</p>
                  <p>{address.line1}</p>
                  <p>{address.line2}</p>
                  {address.landmark && <p className="text-muted-grey">Landmark: {address.landmark}</p>}
                  <p>
                    {address.city}, {address.state} — {address.pincode}
                  </p>
                  <p className="text-muted-grey">Phone: {address.phone}</p>
                </div>

                {!address.isDefault && (
                  <button
                    type="button"
                    onClick={() => makeDefault.mutate(address.id)}
                    disabled={makeDefault.isPending}
                    className="mt-4 cursor-pointer self-start text-sm font-semibold text-accent-green hover:underline disabled:opacity-50"
                  >
                    Set as default
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
      </div>

      {modalOpen && (
        <AddressFormModal address={editing} onClose={() => setModalOpen(false)} />
      )}
    </>
  );
}
