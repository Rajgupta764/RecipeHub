import { useMutation } from '@tanstack/react-query';
import { Flag } from 'lucide-react';
import { useState } from 'react';
import { getErrorMessage } from '../../lib/api';
import { createReport } from '../../lib/social';
import { Button } from './Button';
import { Modal } from './Modal';
import { useToast } from './toastContext';

interface ReportModalProps {
  open: boolean;
  targetType: 'RECIPE' | 'COMMENT' | 'DISH_REVIEW';
  targetId: string;
  /** Human label for the target — "recipe", "comment" or "dish review". */
  label: string;
  onClose: () => void;
}

/** FEATURES D8 — report a recipe, comment or dish review for moderation. */
export function ReportModal({ open, targetType, targetId, label, onClose }: ReportModalProps) {
  const { toast } = useToast();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => createReport({ targetType, targetId, reason: reason.trim() }),
    onSuccess: () => {
      setReason('');
      setError(null);
      toast('Report submitted for moderation');
      onClose();
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  const close = () => {
    setReason('');
    setError(null);
    onClose();
  };

  return (
    <Modal
      open={open}
      title={`Report this ${label}`}
      onClose={close}
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button
            variant="accent"
            loading={mutation.isPending}
            disabled={reason.trim().length === 0}
            onClick={() => mutation.mutate()}
          >
            <Flag className="h-4 w-4" aria-hidden /> Report
          </Button>
        </>
      }
    >
      <label htmlFor="report-reason" className="block text-sm font-semibold text-ink-deep">
        Why are you reporting it?
      </label>
      <textarea
        id="report-reason"
        rows={4}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        placeholder="Spam, harassment, unsafe content…"
        className="mt-1.5 w-full rounded-xl border border-forest/10 bg-card px-4 py-3 text-base text-ink-deep outline-none transition-shadow placeholder:text-muted-grey/70 focus:ring-2 focus:ring-accent-green"
      />
      <p className="mt-1.5 text-xs text-muted-grey">
        Reports are reviewed by moderators. The reported cook never sees who reported them.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-terracotta">
          {error}
        </p>
      )}
    </Modal>
  );
}
