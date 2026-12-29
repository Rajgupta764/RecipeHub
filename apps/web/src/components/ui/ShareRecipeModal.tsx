import { Check, Link2, MessageCircle, Share2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { recipeShareMessage, whatsAppShareUrl, writeTextToClipboard } from '../../lib/sharing';
import { Button } from './Button';
import { Modal } from './Modal';
import { useToast } from './toastContext';

interface ShareRecipeModalProps {
  open: boolean;
  title: string;
  url: string;
  isPrivate?: boolean;
  onClose: () => void;
}

export function ShareRecipeModal({
  open,
  title,
  url,
  isPrivate = false,
  onClose,
}: ShareRecipeModalProps) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<number | null>(null);
  const canNativeShare = typeof navigator.share === 'function';

  useEffect(
    () => () => {
      if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    },
    [],
  );

  async function copyLink(successMessage = 'Recipe link copied') {
    const ok = await writeTextToClipboard(url);
    if (!ok) {
      toast('Could not copy the link. Please copy it from the box above.', 'error');
      return;
    }
    setCopied(true);
    toast(successMessage);
    if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setCopied(false), 2000);
  }

  async function shareNative() {
    if (!navigator.share) return;
    try {
      await navigator.share({ title, text: recipeShareMessage(title, url), url });
      onClose();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      await copyLink('Sharing is not available here — link copied instead');
    }
  }

  return (
    <Modal open={open} title="Share recipe" onClose={onClose}>
      <div className="space-y-4">
        <div>
          <p className="text-sm font-semibold text-ink-deep">{title}</p>
          <p className="mt-1 break-all rounded-xl bg-tint px-3 py-2 text-xs text-muted-grey">
            {url}
          </p>
        </div>

        {isPrivate && (
          <p className="rounded-xl bg-terracotta/10 px-3 py-2 text-xs text-terracotta">
            This recipe is private — only you can open this link.
          </p>
        )}

        <div className="flex flex-col gap-2 sm:flex-row">
          <a
            href={whatsAppShareUrl(title, url)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-forest-deep px-6 text-sm font-semibold text-white transition-all duration-150 ease-out hover:-translate-y-0.5 hover:bg-forest-night active:translate-y-0 active:scale-[0.98] sm:flex-1"
          >
            <MessageCircle className="h-4 w-4" aria-hidden />
            Share on WhatsApp
          </a>
          <Button
            type="button"
            variant="outline"
            className="w-full sm:flex-1"
            onClick={() => void copyLink()}
          >
            {copied ? (
              <Check className="h-4 w-4 text-forest-deep" aria-hidden />
            ) : (
              <Link2 className="h-4 w-4" aria-hidden />
            )}
            {copied ? 'Link copied' : 'Copy link'}
          </Button>
        </div>

        {canNativeShare && (
          <Button
            type="button"
            variant="ghost"
            className="w-full"
            onClick={() => void shareNative()}
          >
            <Share2 className="h-4 w-4" aria-hidden /> More sharing options
          </Button>
        )}

        <p aria-live="polite" className="text-center text-xs text-muted-grey">
          {copied
            ? 'Link copied to your clipboard.'
            : 'Send the recipe link on WhatsApp or copy it to share anywhere.'}
        </p>
      </div>
    </Modal>
  );
}
