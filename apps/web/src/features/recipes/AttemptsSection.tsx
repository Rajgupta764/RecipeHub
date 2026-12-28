import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/authStore';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { Skeleton } from '../../components/ui/Skeleton';
import { getErrorMessage } from '../../lib/api';
import type { RecipeDetail } from '../../lib/recipes';
import { createAttempt, deleteAttempt, listAttempts } from '../../lib/social';

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

interface AttemptsSectionProps {
  recipe: RecipeDetail;
  /** Controlled by RecipeDetailPage's "I Tried This" rail card + section CTA. */
  uploadOpen: boolean;
  onUploadOpen: () => void;
  onUploadClose: () => void;
}

/** FEATURES D6 — attempt gallery + multipart upload (≤5 MB jpeg/png/webp). */
export function AttemptsSection({ recipe, uploadOpen, onUploadOpen, onUploadClose }: AttemptsSectionProps) {
  const authUser = useAuth((s) => s.user);
  const status = useAuth((s) => s.status);
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const attemptsQuery = useQuery({
    queryKey: ['attempts', recipe.id],
    queryFn: () => listAttempts(recipe.id),
  });
  const attempts = attemptsQuery.data?.items ?? [];

  function reset() {
    setFile(null);
    setNote('');
    setError(null);
  }

  const close = () => {
    reset();
    onUploadClose();
  };

  const uploadMutation = useMutation({
    mutationFn: () => {
      if (!file) throw new Error('Choose a photo first');
      return createAttempt(recipe.id, file, note.trim() || undefined);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['attempts', recipe.id] });
      void queryClient.invalidateQueries({ queryKey: ['recipe', recipe.slug] });
      close();
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteAttempt(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['attempts', recipe.id] }),
    onError: (err) => setError(getErrorMessage(err)),
  });

  function pickFile(selected: File | null) {
    setError(null);
    if (!selected) return;
    if (!ACCEPTED.includes(selected.type)) {
      setError('Only JPEG, PNG or WebP images are allowed.');
      return;
    }
    if (selected.size > MAX_BYTES) {
      setError('That photo is over 5 MB — please pick a smaller one.');
      return;
    }
    setFile(selected);
  }

  return (
    <section className="mt-10 rounded-panel border border-forest/10 bg-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-2xl font-semibold text-ink-deep">Cooked it?</h2>
          <p className="mt-1 text-sm text-muted-grey">
            {attempts.length > 0
              ? `${attempts.length} attempt${attempts.length === 1 ? '' : 's'} shared by the community.`
              : 'Share a photo of your attempt — it lands in this gallery.'}
          </p>
        </div>
        {status === 'authenticated' && (
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setError(null);
              onUploadOpen();
            }}
          >
            <Camera className="h-4 w-4" aria-hidden /> Add yours
          </Button>
        )}
      </div>

      {attemptsQuery.isLoading ? (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="aspect-square w-full rounded-xl" />
          ))}
        </div>
      ) : attempts.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-forest/10 px-4 py-8 text-center text-sm text-muted-grey">
          No attempts yet — be the first to show your cook.
        </p>
      ) : (
        <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {attempts.map((attempt) => {
            const own = authUser?.id === attempt.author.id;
            return (
              <li key={attempt.id} className="overflow-hidden rounded-xl border border-forest/10 bg-card">
                <div className="aspect-square overflow-hidden bg-tint">
                  <img
                    src={attempt.imageUrl}
                    alt={`Attempt by ${attempt.author.name}`}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      to={`/profile/${attempt.author.username}`}
                      className="truncate text-sm font-semibold text-ink-deep hover:text-forest-deep"
                    >
                      {attempt.author.name}
                    </Link>
                    <span className="shrink-0 text-xs text-muted-grey">{formatDate(attempt.createdAt)}</span>
                  </div>
                  {attempt.note && (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-grey">{attempt.note}</p>
                  )}
                  {own && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('Delete this attempt photo?')) deleteMutation.mutate(attempt.id);
                      }}
                      className="mt-2 flex cursor-pointer items-center gap-1 text-xs font-semibold text-muted-grey hover:text-terracotta"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {error && (
        <p role="alert" className="mt-4 text-sm text-terracotta">
          {error}
        </p>
      )}

      {/* Upload modal */}
      <Modal
        open={uploadOpen}
        title="I Tried This"
        onClose={close}
        footer={
          <>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={uploadMutation.isPending}
              disabled={!file}
              onClick={() => uploadMutation.mutate()}
            >
              Share attempt
            </Button>
          </>
        }
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(event) => {
            pickFile(event.target.files?.[0] ?? null);
            event.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex w-full cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-forest/10 bg-tint/40 px-4 py-8 text-sm font-semibold text-forest-deep transition-colors hover:border-forest-deep"
        >
          <Camera className="h-6 w-6" aria-hidden />
          {file ? file.name : 'Choose a photo (JPEG/PNG/WebP, max 5 MB)'}
        </button>
        <label htmlFor="attempt-note" className="mt-4 block text-sm font-semibold text-ink-deep">
          Note <span className="font-normal text-muted-grey">(optional)</span>
        </label>
        <textarea
          id="attempt-note"
          rows={3}
          value={note}
          maxLength={500}
          onChange={(event) => setNote(event.target.value)}
          placeholder="How did it turn out?"
          className="mt-1.5 w-full rounded-xl border border-forest/10 bg-card px-4 py-3 text-base text-ink-deep outline-none transition-shadow placeholder:text-muted-grey/70 focus:ring-2 focus:ring-accent-green"
        />
        {error && (
          <p role="alert" className="mt-2 text-sm text-terracotta">
            {error}
          </p>
        )}
      </Modal>
    </section>
  );
}
