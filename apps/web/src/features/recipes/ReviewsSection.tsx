import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Flag, MessageSquare, Pencil, Reply, Send, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/authStore';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { RatingStars } from '../../components/ui/RatingStars';
import { ReportModal } from '../../components/ui/ReportModal';
import { useToast } from '../../components/ui/toastContext';
import { getErrorMessage } from '../../lib/api';
import type { RecipeDetail } from '../../lib/recipes';
import {
  createComment,
  deleteComment,
  listComments,
  rateRecipe,
  updateComment,
  type CommentView,
} from '../../lib/social';

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function Avatar({ name, url, className = 'h-9 w-9' }: { name: string; url: string | null; className?: string }) {
  if (url) return <img src={url} alt="" className={`${className} shrink-0 rounded-full object-cover`} />;
  return (
    <span
      className={`flex ${className} shrink-0 items-center justify-center rounded-full bg-tint font-semibold text-forest-deep`}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

interface ReviewsSectionProps {
  recipe: RecipeDetail;
}

/** FEATURES D1+D3 — rating summary, write-a-review modal, one-level comment thread. */
export function ReviewsSection({ recipe }: ReviewsSectionProps) {
  const authUser = useAuth((s) => s.user);
  const status = useAuth((s) => s.status);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [reviewOpen, setReviewOpen] = useState(false);
  const [stars, setStars] = useState(5);
  const [review, setReview] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);

  const [composer, setComposer] = useState('');
  const [replyTo, setReplyTo] = useState<CommentView | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState('');
  const [commentError, setCommentError] = useState<string | null>(null);
  const [reporting, setReporting] = useState<CommentView | null>(null);

  const commentsQuery = useInfiniteQuery({
    queryKey: ['comments', recipe.id],
    queryFn: ({ pageParam }) => listComments(recipe.id, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined,
  });
  const comments = commentsQuery.data?.pages.flatMap((page) => page.items) ?? [];

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: ['comments', recipe.id] });
    void queryClient.invalidateQueries({ queryKey: ['recipe', recipe.slug] });
  }

  const rateMutation = useMutation({
    mutationFn: () => rateRecipe(recipe.id, stars, review.trim() || undefined),
    onSuccess: () => {
      setReviewOpen(false);
      setReview('');
      setReviewError(null);
      invalidate();
      toast('Rating saved — thanks for the feedback!', 'success');
    },
    onError: (err) => setReviewError(getErrorMessage(err)),
  });

  const createMutation = useMutation({
    mutationFn: (input: { body: string; parentId?: string }) =>
      createComment(recipe.id, input.body, input.parentId),
    onSuccess: () => {
      setComposer('');
      setReplyBody('');
      setReplyTo(null);
      setEditingId(null);
      setCommentError(null);
      invalidate();
    },
    onError: (err) => setCommentError(getErrorMessage(err)),
  });

  const editMutation = useMutation({
    mutationFn: (input: { id: string; body: string }) => updateComment(input.id, input.body),
    onSuccess: () => {
      setEditingId(null);
      setEditBody('');
      setCommentError(null);
      invalidate();
    },
    onError: (err) => setCommentError(getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteComment(id),
    onSuccess: () => {
      setCommentError(null);
      invalidate();
    },
    onError: (err) => setCommentError(getErrorMessage(err)),
  });

  const openReview = (prefillStars?: number) => {
    setStars(prefillStars ?? recipe.viewerRating ?? 0);
    setReview('');
    setReviewError(null);
    setReviewOpen(true);
  };

  function renderComment(comment: CommentView, isReply: boolean) {
    const own = authUser?.id === comment.author.id;
    const edited = comment.updatedAt !== comment.createdAt;

    return (
      <li key={comment.id} className={isReply ? 'border-l-2 border-forest/10 pl-4' : ''}>
        <div className="flex gap-3">
          <Avatar name={comment.author.name} url={comment.author.avatarUrl} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <Link
                to={`/profile/${comment.author.username}`}
                className="text-sm font-semibold text-ink-deep hover:text-forest-deep"
              >
                {comment.author.name}
              </Link>
              <span className="text-xs text-muted-grey" title={formatTime(comment.createdAt)}>
                {formatTime(comment.createdAt)}
                {edited && ' · edited'}
              </span>
            </div>

            {comment.deleted ? (
              <p className="mt-1 text-sm italic text-muted-grey">[deleted]</p>
            ) : editingId === comment.id ? (
              <div className="mt-2">
                <textarea
                  rows={3}
                  value={editBody}
                  onChange={(event) => setEditBody(event.target.value)}
                  autoFocus
                  className="w-full rounded-xl border border-forest/10 bg-card px-3 py-2 text-sm text-ink-deep outline-none focus:ring-2 focus:ring-accent-green"
                />
                <div className="mt-2 flex gap-2">
                  <Button
                    size="sm"
                    loading={editMutation.isPending}
                    disabled={editBody.trim().length === 0}
                    onClick={() => editMutation.mutate({ id: comment.id, body: editBody.trim() })}
                  >
                    Save
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-ink-deep">
                {comment.body}
              </p>
            )}

            {!comment.deleted && editingId !== comment.id && (
              <div className="mt-1.5 flex flex-wrap gap-3 text-xs font-semibold text-muted-grey">
                {status === 'authenticated' && !isReply && (
                  <button
                    type="button"
                    onClick={() => {
                      setReplyTo(comment);
                      setReplyBody('');
                      setEditingId(null);
                    }}
                    className="flex cursor-pointer items-center gap-1 hover:text-forest-deep"
                  >
                    <Reply className="h-3.5 w-3.5" aria-hidden /> Reply
                    {comment.replyCount ? ` (${comment.replyCount})` : ''}
                  </button>
                )}
                {own && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(comment.id);
                        setEditBody(comment.body);
                        setReplyTo(null);
                      }}
                      className="flex cursor-pointer items-center gap-1 hover:text-forest-deep"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('Delete this comment?')) deleteMutation.mutate(comment.id);
                      }}
                      className="flex cursor-pointer items-center gap-1 hover:text-terracotta"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
                    </button>
                  </>
                )}
                {!own && status === 'authenticated' && (
                  <button
                    type="button"
                    onClick={() => setReporting(comment)}
                    className="flex cursor-pointer items-center gap-1 hover:text-terracotta"
                  >
                    <Flag className="h-3.5 w-3.5" aria-hidden /> Report
                  </button>
                )}
              </div>
            )}

            {replyTo?.id === comment.id && (
              <div className="mt-3 flex gap-3">
                <Avatar name={authUser?.name ?? '?'} url={authUser?.avatarUrl ?? null} className="h-7 w-7" />
                <div className="flex-1">
                  <textarea
                    rows={2}
                    value={replyBody}
                    onChange={(event) => setReplyBody(event.target.value)}
                    autoFocus
                    placeholder={`Reply to ${comment.author.name}…`}
                    className="w-full rounded-xl border border-forest/10 bg-card px-3 py-2 text-sm text-ink-deep outline-none focus:ring-2 focus:ring-accent-green placeholder:text-muted-grey/70"
                  />
                  <div className="mt-2 flex gap-2">
                    <Button
                      size="sm"
                      loading={createMutation.isPending}
                      disabled={replyBody.trim().length === 0}
                      onClick={() =>
                        createMutation.mutate({ body: replyBody.trim(), parentId: comment.id })
                      }
                    >
                      Reply
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setReplyTo(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {comment.replies && comment.replies.length > 0 && (
          <ul className="mt-4 space-y-4">
            {comment.replies.map((reply) => renderComment(reply, true))}
          </ul>
        )}
      </li>
    );
  }

  return (
    <section id="reviews" className="mt-10 rounded-panel border border-forest/10 bg-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="text-center">
            <p className="font-heading text-4xl font-semibold text-ink-deep">
              {recipe.ratingCount > 0 ? recipe.ratingAvg.toFixed(1) : '—'}
            </p>
          </div>
          <div>
            {status === 'authenticated' ? (
              <RatingStars
                value={recipe.ratingAvg}
                readOnly={false}
                onChange={(n) => openReview(n)}
                ariaLabel="Rate this recipe"
              />
            ) : (
              <Link to="/login" aria-label="Log in to rate this recipe">
                <RatingStars value={recipe.ratingAvg} ariaLabel="Rate this recipe" />
              </Link>
            )}
            <p className="mt-1 text-sm text-muted-grey">
              {recipe.ratingCount} rating{recipe.ratingCount === 1 ? '' : 's'}
              {recipe.viewerRating ? ` · you gave ${recipe.viewerRating}★` : ''}
            </p>
          </div>
        </div>
        {status === 'authenticated' ? (
          <Button variant="outline" onClick={() => openReview()}>
            <MessageSquare className="h-4 w-4" aria-hidden /> Write a review
          </Button>
        ) : (
          <Link to="/login">
            <Button variant="outline">
              <MessageSquare className="h-4 w-4" aria-hidden /> Write a review
            </Button>
          </Link>
        )}
      </div>

      <h2 className="mt-8 font-heading text-2xl font-semibold text-ink-deep">
        Comments <span className="text-base font-normal text-muted-grey">({recipe.commentCount})</span>
      </h2>

      {status === 'authenticated' && authUser ? (
        <div className="mt-5 flex gap-3">
          <Avatar name={authUser.name} url={authUser.avatarUrl} />
          <div className="flex-1">
            <textarea
              rows={2}
              value={composer}
              onChange={(event) => setComposer(event.target.value)}
              placeholder="Add to the conversation…"
              className="w-full rounded-xl border border-forest/10 bg-card px-4 py-3 text-sm text-ink-deep outline-none transition-shadow focus:ring-2 focus:ring-accent-green placeholder:text-muted-grey/70"
            />
            <div className="mt-2 flex justify-end">
              <Button
                size="sm"
                loading={createMutation.isPending}
                disabled={composer.trim().length === 0}
                onClick={() => createMutation.mutate({ body: composer.trim() })}
              >
                <Send className="h-4 w-4" aria-hidden /> Comment
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <p className="mt-5 rounded-xl bg-tint px-4 py-3 text-sm text-muted-grey">
          <Link to="/login" className="font-semibold text-forest-deep hover:underline">
            Log in
          </Link>{' '}
          to join the conversation.
        </p>
      )}

      {commentError && (
        <p role="alert" className="mt-3 text-sm text-terracotta">
          {commentError}
        </p>
      )}

      {commentsQuery.isLoading ? (
        <p className="mt-6 text-sm text-muted-grey">Loading comments…</p>
      ) : comments.length === 0 ? (
        <p className="mt-6 text-sm text-muted-grey">No comments yet — start the thread.</p>
      ) : (
        <ul className="mt-6 space-y-6">
          {comments.map((comment) => renderComment(comment, false))}
        </ul>
      )}

      {commentsQuery.hasNextPage && (
        <div className="mt-6 text-center">
          <Button
            variant="ghost"
            size="sm"
            loading={commentsQuery.isFetchingNextPage}
            onClick={() => void commentsQuery.fetchNextPage()}
          >
            Load more comments
          </Button>
        </div>
      )}

      {/* Write a review — FEATURES D3 */}
      <Modal
        open={reviewOpen}
        title="Write a review"
        onClose={() => setReviewOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setReviewOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={rateMutation.isPending}
              disabled={stars < 1}
              onClick={() => rateMutation.mutate()}
            >
              Post review
            </Button>
          </>
        }
      >
        <p className="text-sm font-semibold text-ink-deep">Your rating</p>
        <div className="mt-2">
          <RatingStars
            value={stars}
            size="lg"
            readOnly={false}
            onChange={setStars}
            ariaLabel="Your rating"
          />
        </div>
        <label htmlFor="review-text" className="mt-5 block text-sm font-semibold text-ink-deep">
          Review <span className="font-normal text-muted-grey">(optional, max 1000 characters)</span>
        </label>
        <textarea
          id="review-text"
          rows={4}
          value={review}
          maxLength={1000}
          onChange={(event) => setReview(event.target.value)}
          placeholder="How did it turn out? Tips for other cooks…"
          className="mt-1.5 w-full rounded-xl border border-forest/10 bg-card px-4 py-3 text-base text-ink-deep outline-none transition-shadow placeholder:text-muted-grey/70 focus:ring-2 focus:ring-accent-green"
        />
        {reviewError && (
          <p role="alert" className="mt-2 text-sm text-terracotta">
            {reviewError}
          </p>
        )}
      </Modal>

      <ReportModal
        open={reporting !== null}
        targetType="COMMENT"
        targetId={reporting?.id ?? ''}
        label="comment"
        onClose={() => setReporting(null)}
      />
    </section>
  );
}
