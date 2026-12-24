import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ImagePlus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/toastContext';
import { getErrorMessage } from '../../lib/api';
import {
  createKitchen,
  updateKitchen,
  uploadKitchenImage,
  type ManagedKitchen,
} from '../../lib/marketplace';

interface OpenKitchenModalProps {
  onClose: () => void;
  /** When present, edit this kitchen profile instead of creating a new one. */
  kitchen?: ManagedKitchen;
}

const inputCls =
  'mt-1.5 w-full rounded-xl border border-forest/10 bg-card px-3 py-2 text-sm text-ink-deep outline-none placeholder:text-muted-grey/70 focus:ring-2 focus:ring-accent-green disabled:opacity-60';
const labelCls = 'block text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey';
const IMAGE_URL_PATTERN = /^(https?:\/\/|\/uploads\/)/;

/** Self-service onboarding / profile edit: any signed-in user creates or updates their kitchen. */
export function OpenKitchenModal({ onClose, kitchen }: OpenKitchenModalProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const editing = kitchen !== undefined;

  const [name, setName] = useState(kitchen?.name ?? '');
  const [area, setArea] = useState(kitchen?.area ?? '');
  const [tagline, setTagline] = useState(kitchen?.tagline ?? '');
  const [imageUrl, setImageUrl] = useState(kitchen?.imageUrl ?? '');
  const [error, setError] = useState<string | null>(null);

  const upload = useMutation({
    mutationFn: (file: File) => uploadKitchenImage(file),
    onSuccess: (result) => {
      setImageUrl(result.imageUrl);
      setError(null);
      toast(editing ? 'Cover uploaded — save changes to keep it' : 'Cover uploaded — submit to keep it');
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  const save = useMutation({
    mutationFn: (payload: { name: string; area: string; tagline: string; imageUrl: string }) => {
      if (kitchen) {
        return updateKitchen(kitchen.id, {
          name: payload.name,
          area: payload.area,
          tagline: payload.tagline || null,
          imageUrl: payload.imageUrl || null,
        });
      }
      return createKitchen({
        name: payload.name,
        area: payload.area,
        ...(payload.tagline ? { tagline: payload.tagline } : {}),
        ...(payload.imageUrl ? { imageUrl: payload.imageUrl } : {}),
      });
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['my-kitchens'] });
      queryClient.invalidateQueries({ queryKey: ['kitchens'] });
      queryClient.invalidateQueries({ queryKey: ['kitchen'] });
      queryClient.invalidateQueries({ queryKey: ['admin-kitchens'] });
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
      if (editing) {
        toast(
          saved.status === 'PENDING'
            ? `${saved.name} sent for review`
            : `${saved.name} profile updated`,
        );
      } else {
        toast(`${saved.name} submitted for review — add dishes while you wait`);
      }
      onClose();
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Only jpeg, png or webp images are allowed.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be 5 MB or smaller.');
      return;
    }
    setError(null);
    upload.mutate(file);
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedArea = area.trim();
    const trimmedTagline = tagline.trim();
    const trimmedImage = imageUrl.trim();

    if (trimmedName.length < 2 || trimmedName.length > 80) {
      setError('Kitchen name must be 2–80 characters.');
      return;
    }
    if (trimmedArea.length < 2 || trimmedArea.length > 60) {
      setError('Area must be 2–60 characters.');
      return;
    }
    if (trimmedTagline.length > 200) {
      setError('Tagline must be 200 characters or fewer.');
      return;
    }
    if (trimmedImage && !IMAGE_URL_PATTERN.test(trimmedImage)) {
      setError('Image URL must start with http(s):// or be an uploaded image path.');
      return;
    }

    setError(null);
    save.mutate({
      name: trimmedName,
      area: trimmedArea,
      tagline: trimmedTagline,
      imageUrl: trimmedImage,
    });
  }

  const busy = save.isPending || upload.isPending;

  return (
    <Modal
      open
      title={editing ? 'Edit kitchen profile' : 'Open your cloud kitchen'}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="open-kitchen-form"
            size="sm"
            loading={save.isPending}
            disabled={upload.isPending}
          >
            {editing ? 'Save changes' : 'Submit kitchen'}
          </Button>
        </>
      }
    >
      <form id="open-kitchen-form" onSubmit={handleSubmit} className="space-y-4">
        <p className="text-sm leading-relaxed text-muted-grey">
          {editing
            ? kitchen.status === 'REJECTED'
              ? 'Update your profile to resubmit it for admin review. Your kitchen stays closed until approved.'
              : 'Update your kitchen profile. Approved kitchens keep their current status.'
            : 'Set up your kitchen profile for admin review. You can add dishes while you wait; your kitchen goes live once approved.'}
        </p>

        {error && (
          <p role="alert" className="rounded-xl bg-terracotta/10 px-3 py-2 text-sm text-terracotta">
            {error}
          </p>
        )}

        <div>
          <label htmlFor="kitchen-name" className={labelCls}>
            Kitchen name *
          </label>
          <input
            id="kitchen-name"
            value={name}
            disabled={busy}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            placeholder="Amma's Kitchen"
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor="kitchen-area" className={labelCls}>
            Area / neighbourhood *
          </label>
          <input
            id="kitchen-area"
            value={area}
            disabled={busy}
            onChange={(e) => setArea(e.target.value)}
            maxLength={60}
            placeholder="Indiranagar"
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor="kitchen-tagline" className={labelCls}>
            Tagline
          </label>
          <input
            id="kitchen-tagline"
            value={tagline}
            disabled={busy}
            onChange={(e) => setTagline(e.target.value)}
            maxLength={200}
            placeholder="Ghar ka khana, delivered hot"
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor="kitchen-image-url" className={labelCls}>
            Cover photo
          </label>
          <div className="mt-1.5 flex flex-col gap-3 rounded-xl border border-forest/10 bg-card p-3 sm:flex-row sm:items-center">
            <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-sage">
              {imageUrl.trim() ? (
                <img
                  src={imageUrl.trim()}
                  alt="Kitchen cover preview"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-muted-grey">
                  <ImagePlus className="h-5 w-5" aria-hidden />
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <input
                id="kitchen-image-url"
                value={imageUrl}
                disabled={busy}
                onChange={(e) => setImageUrl(e.target.value)}
                maxLength={500}
                placeholder="https://… or upload below"
                className={inputCls.replace('mt-1.5 ', '')}
              />
              <div className="flex flex-wrap items-center gap-2">
                <label
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-forest-deep/30 px-3.5 py-1.5 text-xs font-semibold text-forest-deep transition-colors hover:bg-forest-deep hover:text-white ${
                    busy ? 'pointer-events-none opacity-50' : ''
                  }`}
                >
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden />
                  {upload.isPending ? 'Uploading…' : 'Upload cover'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={busy}
                    onChange={handleFile}
                    className="sr-only"
                  />
                </label>
                {imageUrl.trim() && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setImageUrl('')}
                    className="cursor-pointer text-xs font-semibold text-terracotta hover:underline disabled:opacity-50"
                  >
                    Remove photo
                  </button>
                )}
                <span className="text-[11px] text-muted-grey">JPEG/PNG/WebP · max 5 MB</span>
              </div>
            </div>
          </div>
        </div>
      </form>
    </Modal>
  );
}
