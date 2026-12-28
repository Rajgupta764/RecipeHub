import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Flag,
  MessageSquareText,
  Power,
  ReceiptText,
  Search,
  ShieldCheck,
  Star,
  Store,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Skeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/toastContext';
import { getErrorMessage } from '../../lib/api';
import {
  fetchAdminKitchens,
  fetchAdminOrders,
  fetchAdminReports,
  fetchAdminReviews,
  fetchAdminStats,
  fetchAdminUsers,
  formatINR,
  formatOrderTime,
  KITCHEN_STATUS_LABELS,
  moderateAdminReview,
  ORDER_STATUSES,
  reviewKitchen,
  setAdminUserBanned,
  STATUS_ACTIONS,
  STATUS_LABELS,
  updateAdminReportStatus,
  updateAdminUserRole,
  updateKitchen,
  updateOrderStatus,
  type AdminDishReview,
  type AdminReport,
  type AdminUser,
  type ManagedKitchen,
  type OrderStatus,
  type ReportStatus,
} from '../../lib/marketplace';
import { useAuth } from '../auth/authStore';
import { DishManager } from '../kitchen/DishManager';
import { OrderAddress } from '../orders/OrderAddress';
import { StatusPill } from '../orders/StatusPill';

type StatusFilter = 'ALL' | OrderStatus;

const REPORT_TARGET_LABELS = {
  RECIPE: 'Recipe',
  COMMENT: 'Comment',
  DISH_REVIEW: 'Dish review',
} as const;

const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  PENDING: 'Pending',
  REVIEWED: 'Reviewed',
  RESOLVED: 'Resolved',
  DISMISSED: 'Dismissed',
};

const REPORT_STATUS_TONES: Record<ReportStatus, string> = {
  PENDING: 'bg-terracotta/10 text-terracotta',
  REVIEWED: 'bg-sage text-forest-deep',
  RESOLVED: 'bg-tint text-veg',
  DISMISSED: 'bg-cream text-muted-grey',
};

function SummaryCard({
  label,
  value,
  hint,
  tone = 'text-forest-deep',
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: string;
}) {
  return (
    <div className="rounded-card border border-forest/10 bg-card p-4 shadow-soft">
      <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey">{label}</p>
      <p className={`mt-1 font-heading text-3xl font-semibold ${tone}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-grey">{hint}</p>}
    </div>
  );
}

function SectionError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-terracotta/20 bg-terracotta/5 px-4 py-3 text-sm text-terracotta"
    >
      <span>{message}</span>
      <Button size="sm" variant="outline" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

/** Global admin panel: stats, kitchen moderation, users and all orders. */
export function AdminDashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const user = useAuth((s) => s.user);
  const isAdmin = user?.role === 'ADMIN';

  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [expandedKitchenId, setExpandedKitchenId] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');

  const statsQuery = useQuery({
    queryKey: ['admin-stats'],
    queryFn: fetchAdminStats,
    enabled: isAdmin,
    refetchInterval: 30_000,
  });
  const kitchensQuery = useQuery({
    queryKey: ['admin-kitchens'],
    queryFn: fetchAdminKitchens,
    enabled: isAdmin,
  });
  const usersQuery = useQuery({
    queryKey: ['admin-users'],
    queryFn: fetchAdminUsers,
    enabled: isAdmin,
  });
  const ordersQuery = useQuery({
    queryKey: ['admin-orders'],
    queryFn: fetchAdminOrders,
    enabled: isAdmin,
    refetchInterval: 10_000,
  });
  const reportsQuery = useQuery({
    queryKey: ['admin-reports'],
    queryFn: fetchAdminReports,
    enabled: isAdmin,
    refetchInterval: 30_000,
  });
  const reviewsQuery = useQuery({
    queryKey: ['admin-reviews'],
    queryFn: fetchAdminReviews,
    enabled: isAdmin,
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: OrderStatus }) =>
      updateOrderStatus(id, status),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
      queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] });
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      queryClient.setQueryData(['order', updated.id], updated);
      toast(`Order ${STATUS_LABELS[updated.status].toLowerCase()}`);
    },
    onError: (err) => {
      toast(getErrorMessage(err), 'error');
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
    },
  });

  const kitchenMutation = useMutation({
    mutationFn: ({ id, isOpen }: { id: string; isOpen: boolean }) => updateKitchen(id, { isOpen }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin-kitchens'] });
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
      queryClient.invalidateQueries({ queryKey: ['my-kitchens'] });
      queryClient.invalidateQueries({ queryKey: ['kitchens'] });
      queryClient.invalidateQueries({ queryKey: ['kitchen'] });
      toast(`${updated.name} is now ${updated.isOpen ? 'open' : 'closed'}`);
    },
    onError: (err) => {
      toast(getErrorMessage(err), 'error');
      queryClient.invalidateQueries({ queryKey: ['admin-kitchens'] });
    },
  });

  const reviewMutation = useMutation({
    mutationFn: ({
      id,
      status,
      note,
    }: {
      id: string;
      status: 'APPROVED' | 'REJECTED';
      note?: string;
    }) => reviewKitchen(id, { status, note }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin-kitchens'] });
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
      queryClient.invalidateQueries({ queryKey: ['my-kitchens'] });
      queryClient.invalidateQueries({ queryKey: ['kitchens'] });
      queryClient.invalidateQueries({ queryKey: ['kitchen'] });
      toast(
        updated.status === 'APPROVED'
          ? `${updated.name} approved`
          : `${updated.name} rejected — owner notified in their dashboard`,
      );
    },
    onError: (err) => {
      toast(getErrorMessage(err), 'error');
      queryClient.invalidateQueries({ queryKey: ['admin-kitchens'] });
    },
  });

  const roleMutation = useMutation({
    mutationFn: ({ id, role }: { id: string; role: 'USER' | 'ADMIN' }) =>
      updateAdminUserRole(id, role),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
      toast(`${updated.name} is now ${updated.role === 'ADMIN' ? 'an admin' : 'a customer'}`);
    },
    onError: (err) => {
      toast(getErrorMessage(err), 'error');
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
  });

  const banMutation = useMutation({
    mutationFn: ({
      id,
      banned,
      reason,
    }: {
      id: string;
      banned: boolean;
      reason?: string;
    }) => setAdminUserBanned(id, { banned, ...(reason ? { reason } : {}) }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
      toast(updated.isBanned ? `${updated.name} banned` : `${updated.name} unbanned`);
    },
    onError: (err) => {
      toast(getErrorMessage(err), 'error');
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
  });

  const reportMutation = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string;
      status: 'REVIEWED' | 'RESOLVED' | 'DISMISSED';
    }) => updateAdminReportStatus(id, status),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
      queryClient.invalidateQueries({ queryKey: ['admin-reviews'] });
      toast(`Report ${REPORT_STATUS_LABELS[updated.status].toLowerCase()}`);
    },
    onError: (err) => {
      toast(getErrorMessage(err), 'error');
      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
    },
  });

  const reviewModerationMutation = useMutation({
    mutationFn: ({
      id,
      hidden,
      note,
    }: {
      id: string;
      hidden: boolean;
      note?: string;
    }) => moderateAdminReview(id, { hidden, ...(note ? { note } : {}) }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin-reviews'] });
      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
      queryClient.invalidateQueries({ queryKey: ['kitchen'] });
      queryClient.invalidateQueries({ queryKey: ['kitchens'] });
      toast(updated.status === 'HIDDEN' ? 'Review hidden from public menu' : 'Review restored');
    },
    onError: (err) => {
      toast(getErrorMessage(err), 'error');
      queryClient.invalidateQueries({ queryKey: ['admin-reviews'] });
    },
  });

  function handleReject(kitchen: ManagedKitchen) {
    const note = window.prompt(
      `Reject ${kitchen.name}? Add an optional note for the owner:`,
      '',
    );
    if (note === null) return;
    reviewMutation.mutate({
      id: kitchen.id,
      status: 'REJECTED',
      ...(note.trim() ? { note: note.trim() } : {}),
    });
  }

  function handleRoleToggle(account: AdminUser) {
    const next = account.role === 'ADMIN' ? 'USER' : 'ADMIN';
    const message =
      next === 'ADMIN'
        ? `Give ${account.name} admin access?`
        : `Remove admin access from ${account.name}?`;
    if (!window.confirm(message)) return;
    roleMutation.mutate({ id: account.id, role: next });
  }

  function handleBanToggle(account: AdminUser) {
    if (account.isBanned) {
      banMutation.mutate({ id: account.id, banned: false });
      return;
    }
    const reason = window.prompt(`Ban ${account.name}? Optional reason for the record:`, '');
    if (reason === null) return;
    banMutation.mutate({
      id: account.id,
      banned: true,
      ...(reason.trim() ? { reason: reason.trim() } : {}),
    });
  }

  function handleReviewVisibility(review: AdminDishReview) {
    if (review.status === 'VISIBLE') {
      const note = window.prompt(
        'Hide this review? It stays on record, is removed from public ratings and the owner cannot delete it. Optional moderation note:',
        '',
      );
      if (note === null) return;
      reviewModerationMutation.mutate({
        id: review.id,
        hidden: true,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      return;
    }
    reviewModerationMutation.mutate({ id: review.id, hidden: false });
  }

  if (!isAdmin) {
    return (
      <div className="container-page section">
        <EmptyState
          icon={<ShieldCheck className="h-10 w-10" aria-hidden />}
          title="Admins only"
          description="You need an administrator account to open the marketplace admin panel."
          actionLabel="Back to home"
          onAction={() => navigate('/')}
        />
      </div>
    );
  }

  const stats = statsQuery.data;
  const kitchens = kitchensQuery.data ?? [];
  const users = usersQuery.data ?? [];
  const orders = ordersQuery.data ?? [];
  const reports = reportsQuery.data ?? [];
  const reviewOverview = reviewsQuery.data;
  const adminReviews = reviewOverview?.reviews ?? [];
  const flaggedDishes = reviewOverview?.flaggedDishes ?? [];
  const loading =
    statsQuery.isLoading ||
    kitchensQuery.isLoading ||
    usersQuery.isLoading ||
    ordersQuery.isLoading ||
    reportsQuery.isLoading ||
    reviewsQuery.isLoading;
  const moderationHasError = reportsQuery.isError || reviewsQuery.isError;
  const query = userSearch.trim().toLowerCase();
  const filteredUsers = users.filter(
    (account) =>
      !query ||
      account.name.toLowerCase().includes(query) ||
      account.username.toLowerCase().includes(query) ||
      account.email.toLowerCase().includes(query),
  );
  const counts = new Map<StatusFilter, number>([['ALL', orders.length]]);
  for (const status of ORDER_STATUSES) {
    counts.set(status, orders.filter((order) => order.status === status).length);
  }
  const filteredOrders = filter === 'ALL' ? orders : orders.filter((order) => order.status === filter);
  const filters: StatusFilter[] = ['ALL', ...ORDER_STATUSES];

  return (
    <>
      <PageHeader
        eyebrow="Admin panel"
        title={
          <>
            Marketplace <span className="italic text-accent-green">operations</span>
          </>
        }
        description="Approve kitchens, manage user accounts, oversee menus and push any order through its delivery status."
        crumbs={[{ label: 'Admin panel' }]}
      />

      <div className="container-page section">
        {loading ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-24 w-full rounded-card" />
              ))}
            </div>
            <Skeleton className="h-48 w-full rounded-card" />
            <Skeleton className="h-48 w-full rounded-card" />
            <Skeleton className="h-48 w-full rounded-card" />
          </div>
        ) : (
          <div className="space-y-10">
            {/* Summary */}
            {statsQuery.isError ? (
              <SectionError
                message="Summary stats couldn't load."
                onRetry={() => void statsQuery.refetch()}
              />
            ) : (
              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <SummaryCard
                  label="Users"
                  value={stats?.users ?? 0}
                  hint={`${stats?.bannedUsers ?? 0} banned`}
                />
                <SummaryCard
                  label="Kitchens"
                  value={stats?.kitchens ?? 0}
                  hint={`${stats?.pendingKitchens ?? 0} awaiting review`}
                />
                <SummaryCard
                  label="Open now"
                  value={stats?.openKitchens ?? 0}
                  hint={`${stats?.dishes ?? 0} dishes across all menus`}
                  tone="text-veg"
                />
                <SummaryCard label="Orders" value={stats?.orders ?? 0} />
                <SummaryCard
                  label="Active orders"
                  value={stats?.activeOrders ?? 0}
                  tone="text-terracotta"
                />
                <SummaryCard
                  label="Delivered revenue"
                  value={formatINR(stats?.deliveredRevenueCents ?? 0)}
                  hint="Cash on delivery, completed orders"
                  tone="text-accent-green"
                />
              </section>
            )}

            {/* Kitchens */}
            <section>
              <h2 className="font-heading text-2xl font-semibold text-forest-deep">Kitchens</h2>
              <div className="mt-4 space-y-4">
                {kitchensQuery.isError ? (
                  <SectionError
                    message="Kitchens couldn't load."
                    onRetry={() => void kitchensQuery.refetch()}
                  />
                ) : kitchens.length === 0 ? (
                  <EmptyState
                    icon={<Store className="h-10 w-10" aria-hidden />}
                    title="No kitchens yet"
                    description="Seed the marketplace to create demo kitchens."
                  />
                ) : (
                  kitchens.map((kitchen) => {
                    const expanded = expandedKitchenId === kitchen.id;
                    const approved = kitchen.status === 'APPROVED';
                    const toggling =
                      kitchenMutation.isPending && kitchenMutation.variables?.id === kitchen.id;
                    const reviewing =
                      reviewMutation.isPending && reviewMutation.variables?.id === kitchen.id;
                    const statusLabel = approved
                      ? kitchen.isOpen
                        ? 'Open'
                        : 'Closed'
                      : KITCHEN_STATUS_LABELS[kitchen.status];
                    return (
                      <div key={kitchen.id}>
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-forest/10 bg-card p-5 shadow-soft">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-heading text-lg font-semibold text-forest-deep">
                                {kitchen.name}
                              </h3>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                  approved
                                    ? kitchen.isOpen
                                      ? 'bg-tint text-veg'
                                      : 'bg-terracotta/10 text-terracotta'
                                    : kitchen.status === 'PENDING'
                                      ? 'bg-sage text-forest-deep'
                                      : 'bg-terracotta/10 text-terracotta'
                                }`}
                              >
                                {statusLabel}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-muted-grey">
                              {kitchen.area} · by {kitchen.owner.name} (@{kitchen.owner.username}) ·{' '}
                              {kitchen.dishes.length} dish{kitchen.dishes.length === 1 ? '' : 'es'}
                            </p>
                            {kitchen.reviewNote && (
                              <p className="mt-1 max-w-2xl text-xs text-terracotta">
                                Review note: {kitchen.reviewNote}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {!approved && (
                              <Button
                                size="sm"
                                loading={
                                  reviewing && reviewMutation.variables?.status === 'APPROVED'
                                }
                                onClick={() =>
                                  reviewMutation.mutate({
                                    id: kitchen.id,
                                    status: 'APPROVED',
                                  })
                                }
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden />
                                Approve
                              </Button>
                            )}
                            {kitchen.status !== 'REJECTED' && (
                              <Button
                                size="sm"
                                variant="outline"
                                loading={
                                  reviewing && reviewMutation.variables?.status === 'REJECTED'
                                }
                                onClick={() => handleReject(kitchen)}
                              >
                                <X className="h-3.5 w-3.5" aria-hidden />
                                Reject
                              </Button>
                            )}
                            {approved && (
                              <Button
                                size="sm"
                                variant={kitchen.isOpen ? 'outline' : 'primary'}
                                loading={toggling}
                                onClick={() =>
                                  kitchenMutation.mutate({
                                    id: kitchen.id,
                                    isOpen: !kitchen.isOpen,
                                  })
                                }
                              >
                                <Power className="h-3.5 w-3.5" aria-hidden />
                                {kitchen.isOpen ? 'Close kitchen' : 'Open kitchen'}
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setExpandedKitchenId(expanded ? null : kitchen.id)}
                            >
                              {expanded ? (
                                <ChevronUp className="h-3.5 w-3.5" aria-hidden />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                              )}
                              {expanded ? 'Hide menu' : 'Manage menu'}
                            </Button>
                            {approved && (
                              <Link
                                to={`/kitchens/${kitchen.slug}`}
                                className="text-sm font-semibold text-accent-green hover:underline"
                              >
                                View menu →
                              </Link>
                            )}
                          </div>
                        </div>
                        {expanded && <DishManager kitchen={kitchen} />}
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* Moderation */}
            <section>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-2xl font-semibold text-forest-deep">Moderation</h2>
                <span className="text-xs text-muted-grey">
                  {reviewOverview?.counts.visibleReviews ?? 0} visible ·{' '}
                  {reviewOverview?.counts.hiddenReviews ?? 0} hidden reviews · {reports.length}{' '}
                  report{reports.length === 1 ? '' : 's'}
                </span>
              </div>

              {flaggedDishes.length > 0 && (
                <div className="mt-4 rounded-card border border-terracotta/20 bg-terracotta/5 p-4">
                  <h3 className="flex items-center gap-2 font-semibold text-terracotta">
                    <Flag className="h-4 w-4" aria-hidden />
                    Flagged dishes ({flaggedDishes.length})
                  </h3>
                  <ul className="mt-3 space-y-2">
                    {flaggedDishes.map((dish) => (
                      <li
                        key={dish.id}
                        className="flex flex-wrap items-start justify-between gap-2 rounded-xl bg-card px-4 py-3 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-forest-deep">
                            {dish.name} <span className="font-normal text-muted-grey">· {dish.kitchen.name}</span>
                          </p>
                          <p className="mt-0.5 text-xs text-terracotta">
                            {dish.flagReason ?? 'Flagged for admin review'}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-grey">
                            Last 30 days: {dish.ratingAvg !== null ? `${dish.ratingAvg.toFixed(1)}★` : '—'} from{' '}
                            {dish.ratingCount} review{dish.ratingCount === 1 ? '' : 's'} ·{' '}
                            {dish.available ? 'Available' : 'Sold out'}
                          </p>
                        </div>
                        <Link
                          to={`/kitchens/${dish.kitchen.slug}`}
                          className="text-xs font-semibold text-accent-green hover:underline"
                        >
                          View menu →
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {moderationHasError ? (
                <div className="mt-5">
                  <SectionError
                    message="Reports or dish reviews couldn't load."
                    onRetry={() => {
                      if (reportsQuery.isError) void reportsQuery.refetch();
                      if (reviewsQuery.isError) void reviewsQuery.refetch();
                    }}
                  />
                </div>
              ) : (
              <div className="mt-5 grid grid-cols-1 gap-6 xl:grid-cols-2">
                <div>
                  <h3 className="font-heading text-xl font-semibold text-forest-deep">Reports</h3>
                  {reports.length === 0 ? (
                    <p className="mt-3 rounded-card border border-dashed border-forest/15 bg-card px-4 py-6 text-center text-sm text-muted-grey">
                      No reports yet. Reported recipes, comments and dish reviews appear here.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-3">
                      {reports.map((report: AdminReport) => {
                        const reportBusy =
                          reportMutation.isPending && reportMutation.variables?.id === report.id;
                        const canTriage =
                          report.status !== 'RESOLVED' && report.status !== 'DISMISSED';
                        return (
                          <li
                            key={report.id}
                            className="rounded-card border border-forest/10 bg-card p-4 shadow-soft"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded-full bg-sage px-2.5 py-0.5 text-[11px] font-semibold text-forest-deep">
                                    {REPORT_TARGET_LABELS[report.targetType]}
                                  </span>
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                      REPORT_STATUS_TONES[report.status]
                                    }`}
                                  >
                                    {REPORT_STATUS_LABELS[report.status]}
                                  </span>
                                </div>
                                <p className="mt-2 break-words text-sm font-medium text-forest-deep">
                                  {report.targetSummary}
                                </p>
                                {report.targetStatus && (
                                  <p className="mt-0.5 text-xs text-muted-grey">
                                    Review status: {report.targetStatus.toLowerCase()}
                                  </p>
                                )}
                                <p className="mt-1 break-words text-sm text-ink-deep">
                                  <span className="text-muted-grey">Reason: </span>
                                  {report.reason}
                                </p>
                                <p className="mt-1 text-xs text-muted-grey">
                                  Reported by {report.reporter.name} (@{report.reporter.username}) ·{' '}
                                  {formatOrderTime(report.createdAt)}
                                </p>
                              </div>
                            </div>
                            {canTriage && (
                              <div className="mt-3 flex flex-wrap gap-2">
                                {report.status === 'PENDING' && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    loading={reportBusy}
                                    onClick={() =>
                                      reportMutation.mutate({ id: report.id, status: 'REVIEWED' })
                                    }
                                  >
                                    Mark reviewed
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  loading={reportBusy}
                                  onClick={() =>
                                    reportMutation.mutate({ id: report.id, status: 'RESOLVED' })
                                  }
                                >
                                  Resolve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  loading={reportBusy}
                                  onClick={() =>
                                    reportMutation.mutate({ id: report.id, status: 'DISMISSED' })
                                  }
                                >
                                  Dismiss
                                </Button>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-heading text-xl font-semibold text-forest-deep">
                      Dish reviews
                    </h3>
                    <span className="text-xs text-muted-grey">
                      Hide abuse only — genuine negative reviews stay visible
                    </span>
                  </div>
                  {adminReviews.length === 0 ? (
                    <p className="mt-3 rounded-card border border-dashed border-forest/15 bg-card px-4 py-6 text-center text-sm text-muted-grey">
                      <MessageSquareText className="mx-auto mb-2 h-6 w-6 text-muted-grey" aria-hidden />
                      No dish reviews yet. Customers can review dishes after a delivered order.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-3">
                      {adminReviews.map((review) => {
                        const moderationBusy =
                          reviewModerationMutation.isPending &&
                          reviewModerationMutation.variables?.id === review.id;
                        return (
                          <li
                            key={review.id}
                            className="rounded-card border border-forest/10 bg-card p-4 shadow-soft"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-forest-deep">
                                    {review.dish.name}
                                  </span>
                                  <span className="text-xs text-muted-grey">
                                    {review.kitchen.name}
                                  </span>
                                  <span
                                    className="inline-flex items-center gap-0.5"
                                    aria-label={`${review.stars} out of 5 stars`}
                                  >
                                    {[1, 2, 3, 4, 5].map((n) => (
                                      <Star
                                        key={n}
                                        className={`h-3.5 w-3.5 ${
                                          n <= review.stars
                                            ? 'fill-accent-green text-accent-green'
                                            : 'text-line'
                                        }`}
                                        aria-hidden
                                      />
                                    ))}
                                  </span>
                                </div>
                                <p className="mt-1 text-xs text-muted-grey">
                                  {review.user.name} (@{review.user.username}) ·{' '}
                                  {formatOrderTime(review.createdAt)}
                                </p>
                                {review.comment ? (
                                  <p className="mt-2 break-words text-sm text-ink-deep">
                                    {review.comment}
                                  </p>
                                ) : (
                                  <p className="mt-2 text-xs italic text-muted-grey">
                                    No written comment
                                  </p>
                                )}
                                {review.ownerReply && (
                                  <p className="mt-2 rounded-lg bg-tint px-3 py-2 text-xs text-forest-deep">
                                    <span className="font-semibold">Owner reply: </span>
                                    {review.ownerReply}
                                  </p>
                                )}
                                {review.moderationNote && (
                                  <p className="mt-2 text-xs text-terracotta">
                                    Moderation note: {review.moderationNote}
                                  </p>
                                )}
                              </div>
                              <div className="flex shrink-0 flex-col items-end gap-2">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                    review.status === 'VISIBLE'
                                      ? 'bg-tint text-veg'
                                      : 'bg-terracotta/10 text-terracotta'
                                  }`}
                                >
                                  {review.status === 'VISIBLE' ? 'Visible' : 'Hidden'}
                                </span>
                                <Button
                                  size="sm"
                                  variant={review.status === 'VISIBLE' ? 'outline' : 'primary'}
                                  loading={moderationBusy}
                                  onClick={() => handleReviewVisibility(review)}
                                >
                                  {review.status === 'VISIBLE' ? 'Hide review' : 'Restore'}
                                </Button>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
              )}
            </section>

            {/* Users */}
            <section>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-2xl font-semibold text-forest-deep">Users</h2>
                <span className="text-xs text-muted-grey">
                  {users.length} account{users.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="relative mt-4 max-w-sm">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-grey"
                  aria-hidden
                />
                <input
                  value={userSearch}
                  onChange={(event) => setUserSearch(event.target.value)}
                  placeholder="Search name, username or email"
                  aria-label="Search users"
                  className="w-full rounded-full border border-forest/10 bg-card py-2 pl-9 pr-4 text-sm text-ink-deep outline-none placeholder:text-muted-grey/70 focus:ring-2 focus:ring-accent-green"
                />
              </div>
              {usersQuery.isError ? (
                <div className="mt-4">
                  <SectionError
                    message="Users couldn't load."
                    onRetry={() => void usersQuery.refetch()}
                  />
                </div>
              ) : filteredUsers.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    icon={<Users className="h-10 w-10" aria-hidden />}
                    title={users.length === 0 ? 'No users yet' : 'No users match your search'}
                    description={
                      users.length === 0
                        ? 'Registered accounts appear here as soon as someone signs up.'
                        : 'Try a different name, username or email address.'
                    }
                  />
                </div>
              ) : (
                <ul className="mt-4 space-y-3">
                  {filteredUsers.map((account) => {
                    const isSelf = user?.id === account.id;
                    const roleBusy =
                      roleMutation.isPending && roleMutation.variables?.id === account.id;
                    const banBusy =
                      banMutation.isPending && banMutation.variables?.id === account.id;
                    const joined = new Date(account.createdAt).toLocaleDateString('en-GB', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    });
                    return (
                      <li
                        key={account.id}
                        className="rounded-card border border-forest/10 bg-card p-5 shadow-soft"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-semibold text-forest-deep">{account.name}</h3>
                              <span className="text-xs text-muted-grey">@{account.username}</span>
                              {account.role === 'ADMIN' && (
                                <span className="rounded-full bg-forest-deep px-2.5 py-0.5 text-[11px] font-semibold text-white">
                                  Admin
                                </span>
                              )}
                              {account.isBanned && (
                                <span className="rounded-full bg-terracotta/10 px-2.5 py-0.5 text-[11px] font-semibold text-terracotta">
                                  Banned
                                </span>
                              )}
                              {isSelf && (
                                <span className="rounded-full bg-tint px-2.5 py-0.5 text-[11px] font-semibold text-forest-deep">
                                  You
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-sm text-ink-deep">{account.email}</p>
                            <p className="mt-0.5 text-xs text-muted-grey">
                              Joined {joined} · {account.ordersCount} order
                              {account.ordersCount === 1 ? '' : 's'} · {account.kitchensCount}{' '}
                              kitchen{account.kitchensCount === 1 ? '' : 's'} ·{' '}
                              {account.recipesCount} recipe
                              {account.recipesCount === 1 ? '' : 's'}
                            </p>
                            {account.isBanned && (
                              <p className="mt-1 text-xs text-terracotta">
                                Banned{account.banReason ? `: ${account.banReason}` : ''}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isSelf}
                              loading={roleBusy}
                              onClick={() => handleRoleToggle(account)}
                            >
                              {account.role === 'ADMIN' ? 'Remove admin' : 'Make admin'}
                            </Button>
                            <Button
                              size="sm"
                              variant={account.isBanned ? 'outline' : 'accent'}
                              disabled={isSelf}
                              loading={banBusy}
                              onClick={() => handleBanToggle(account)}
                            >
                              {account.isBanned ? 'Unban' : 'Ban user'}
                            </Button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Orders */}
            <section>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-2xl font-semibold text-forest-deep">All orders</h2>
                <span className="text-xs text-muted-grey">Refreshes every 10 seconds</span>
              </div>

              <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filter orders by status">
                {filters.map((status) => {
                  const active = filter === status;
                  return (
                    <button
                      key={status}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFilter(status)}
                      className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-forest-deep text-white'
                          : 'border border-forest/10 bg-card text-ink-deep hover:bg-tint'
                      }`}
                    >
                      {status === 'ALL' ? 'All' : STATUS_LABELS[status]}
                      <span className={`ml-1.5 ${active ? 'text-white/75' : 'text-muted-grey'}`}>
                        {counts.get(status) ?? 0}
                      </span>
                    </button>
                  );
                })}
              </div>

              {ordersQuery.isError ? (
                <div className="mt-4">
                  <SectionError
                    message="Orders couldn't load."
                    onRetry={() => void ordersQuery.refetch()}
                  />
                </div>
              ) : filteredOrders.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    icon={<ReceiptText className="h-10 w-10" aria-hidden />}
                    title={filter === 'ALL' ? 'No orders yet' : 'No orders with this status'}
                    description="Orders placed across all kitchens appear here with live status controls."
                  />
                </div>
              ) : (
                <ul className="mt-4 space-y-4">
                  {filteredOrders.map((order) => (
                    <li
                      key={order.id}
                      className="rounded-card border border-forest/10 bg-card p-5 shadow-soft"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="font-semibold text-forest-deep">
                            {order.customer.name}{' '}
                            <span className="font-normal text-muted-grey">
                              @{order.customer.username}
                            </span>
                          </h3>
                          <p className="mt-0.5 text-xs text-muted-grey">
                            {order.kitchen.name} · placed {formatOrderTime(order.placedAt)}
                          </p>
                        </div>
                        <StatusPill status={order.status} />
                      </div>

                      <ul className="mt-3 space-y-1 text-sm text-ink-deep">
                        {order.items.map((item) => (
                          <li key={item.id}>
                            {item.name} <span className="text-muted-grey">× {item.quantity}</span>
                          </li>
                        ))}
                      </ul>

                      <OrderAddress order={order} />

                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <span className="mr-2 text-sm font-semibold text-forest-deep">
                          {formatINR(order.totalCents)} · COD
                        </span>
                        {order.nextStatuses.map((next) => (
                          <Button
                            key={next}
                            size="sm"
                            variant={next === 'CANCELLED' ? 'outline' : 'primary'}
                            loading={
                              statusMutation.isPending &&
                              statusMutation.variables?.id === order.id &&
                              statusMutation.variables?.status === next
                            }
                            onClick={() => statusMutation.mutate({ id: order.id, status: next })}
                          >
                            {STATUS_ACTIONS[next]}
                          </Button>
                        ))}
                        <Link
                          to={`/orders/${order.id}`}
                          className="ml-auto text-sm font-semibold text-accent-green hover:underline"
                        >
                          Open order →
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>
    </>
  );
}
