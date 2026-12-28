import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Bell,
  Camera,
  ChefHat,
  Heart,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  NotebookPen,
  ReceiptText,
  ShieldCheck,
  Star,
  Store,
  UserPlus,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import { type ReactNode, useEffect, useSyncExternalStore, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../features/auth/authStore';
import { listNotifications, type NotificationView } from '../../lib/social';
import { Button } from '../ui/Button';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function AvatarButton({ onClick }: { onClick: () => void }) {
  const user = useAuth((s) => s.user);
  if (!user) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Account menu"
      aria-haspopup="menu"
      className="cursor-pointer overflow-hidden rounded-full ring-2 ring-forest/10 transition-shadow hover:ring-forest-deep"
    >
      {user.avatarUrl ? (
        <img src={user.avatarUrl} alt="" className="h-9 w-9 object-cover" />
      ) : (
        <span className="flex h-9 w-9 items-center justify-center bg-forest-deep text-xs font-semibold text-white">
          {initials(user.name)}
        </span>
      )}
    </button>
  );
}

function timeAgo(iso: string): string {
  const seconds = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

const notificationIcons: Record<NotificationView['type'], typeof Bell> = {
  LIKE: Heart,
  COMMENT: MessageSquare,
  RATING: Star,
  ATTEMPT: Camera,
  FOLLOW: UserPlus,
  ORDER_STATUS: ReceiptText,
  NEW_ORDER: ReceiptText,
};

const orderStatusLabels: Record<string, string> = {
  PLACED: 'placed',
  ACCEPTED: 'accepted',
  PREPARING: 'preparing',
  READY: 'ready',
  OUT_FOR_DELIVERY: 'out for delivery',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
};

function notificationText(notification: NotificationView): string {
  const recipePart = notification.recipe ? `“${notification.recipe.title}”` : 'your recipe';
  const orderPart = notification.order?.kitchenName ?? 'your order';
  switch (notification.type) {
    case 'LIKE':
      return `${notification.actor.name} liked ${recipePart}`;
    case 'COMMENT':
      return `${notification.actor.name} commented on ${recipePart}`;
    case 'RATING':
      return `${notification.actor.name} rated ${recipePart} ${notification.stars}★.`;
    case 'ATTEMPT':
      return `${notification.actor.name} tried ${recipePart}`;
    case 'FOLLOW':
      return `${notification.actor.name} started following you`;
    case 'ORDER_STATUS': {
      const status = orderStatusLabels[notification.order?.status ?? ''] ?? 'updated';
      return `Your order at ${orderPart} is ${status}`;
    }
    case 'NEW_ORDER':
      return `${notification.actor.name} placed an order at ${orderPart}`;
  }
}

function NotificationBell({ onNavigate }: { onNavigate?: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const query = useQuery({
    queryKey: ['notifications'],
    queryFn: listNotifications,
    refetchInterval: 60_000,
  });

  useEffect(() => {
    if (!open) return;
    function onDocClick(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const items = query.data?.items ?? [];

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-label="Notifications"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="relative cursor-pointer rounded-full p-2 text-ink-deep transition-colors hover:bg-tint"
      >
        <Bell className="h-5 w-5" aria-hidden />
        {items.length > 0 && (
          <span
            className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-terracotta"
            aria-hidden
          />
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 max-h-[70vh] w-80 max-w-[calc(100vw-4rem)] overflow-y-auto rounded-xl border border-forest/10 bg-card shadow-chip">
          <div className="border-b border-forest/10 px-4 py-3">
            <p className="text-sm font-semibold text-ink-deep">Notifications</p>
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-grey">
              Nothing yet — likes and comments on your recipes show up here.
            </p>
          ) : (
            <ul>
              {items.map((notification) => {
                const Icon = notificationIcons[notification.type];
                const to = notification.order
                  ? `/orders/${notification.order.id}`
                  : notification.recipe
                    ? `/recipes/${notification.recipe.slug}`
                    : `/profile/${notification.actor.username}`;
                return (
                  <li key={notification.id} className="border-b border-forest/10 last:border-0">
                    <Link
                      to={to}
                      onClick={() => {
                        setOpen(false);
                        onNavigate?.();
                      }}
                      className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-tint"
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sage text-forest-deep">
                        <Icon className="h-4 w-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm leading-snug text-ink-deep">
                          {notificationText(notification)}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted-grey">
                          {timeAgo(notification.createdAt)} ago
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function navLinkCls(isActive: boolean): string {
  return `rounded-full px-4 py-2 text-sm font-medium transition-colors ${
    isActive
      ? 'bg-forest-deep text-white'
      : 'text-ink-deep/75 hover:bg-tint hover:text-forest-deep'
  }`;
}

const navLinks = [
  { to: '/', label: 'Discover', end: true },
  { to: '/search', label: 'Search', end: false },
  { to: '/ai', label: 'AI Kitchen', end: false },
  { to: '/kitchens', label: 'Kitchens', end: false },
  { to: '/planner', label: 'Planner', end: false },
  { to: '/community', label: 'Community', end: false },
];

function MobileLink({
  to,
  end,
  onNavigate,
  children,
}: {
  to: string;
  end?: boolean;
  onNavigate: () => void;
  children: ReactNode;
}) {
  return (
    <NavLink to={to} end={end} onClick={onNavigate} className={({ isActive }) => navLinkCls(isActive)}>
      {children}
    </NavLink>
  );
}

function MobileAccountLink({
  to,
  icon: Icon,
  onNavigate,
  children,
}: {
  to: string;
  icon: LucideIcon;
  onNavigate: () => void;
  children: ReactNode;
}) {
  return (
    <NavLink
      to={to}
      onClick={onNavigate}
      className={({ isActive }) =>
        `flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium transition-colors ${
          isActive
            ? 'bg-forest-deep text-white'
            : 'text-ink-deep/75 hover:bg-tint hover:text-forest-deep'
        }`
      }
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden />
      <span className="min-w-0 truncate">{children}</span>
    </NavLink>
  );
}

function subscribeScroll(callback: () => void): () => void {
  window.addEventListener('scroll', callback, { passive: true });
  return () => window.removeEventListener('scroll', callback);
}

export function NavBar() {
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const user = useAuth((s) => s.user);
  const status = useAuth((s) => s.status);
  const logout = useAuth((s) => s.logout);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const menuRef = useRef<HTMLDivElement>(null);

  const isHome = pathname === '/';
  const scrolled = useSyncExternalStore(
    subscribeScroll,
    () => window.scrollY > 24,
    () => false,
  );

  useEffect(() => {
    if (!menuOpen) return;
    function onDocClick(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  async function onLogout() {
    setMenuOpen(false);
    setOpen(false);
    await logout();
    navigate('/');
  }

  const closeMobile = () => setOpen(false);

  const overlay = isHome && !scrolled;
  const headerCls = overlay
    ? 'sticky top-0 z-40 bg-transparent'
    : 'sticky top-0 z-40 bg-cream-warm/95 backdrop-blur';

  return (
    <header className={headerCls}>
      <div className="mx-auto flex w-full max-w-[1360px] items-center justify-between gap-3 px-6 py-3 lg:px-10">
        {/* Left pill — logo + primary nav + hamburger */}
        <div className="flex h-12 items-center gap-2 rounded-full bg-card py-1.5 pl-1.5 pr-3 shadow-chip lg:gap-1 lg:pr-2">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2 rounded-full py-1 pl-1 pr-2"
            aria-label="RecipeHub home"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-forest-deep text-white">
              <ChefHat className="h-5 w-5" aria-hidden />
            </span>
            <span className="font-heading text-lg font-semibold leading-none text-ink-deep lg:text-xl">
              Recipe<span className="text-accent-green">Hub</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            {navLinks.map((link) => (
              <NavLink key={link.to} to={link.to} end={link.end} className={({ isActive }) => navLinkCls(isActive)}>
                {link.label}
              </NavLink>
            ))}
          </nav>

          <button
            type="button"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="ml-auto cursor-pointer rounded-full p-2 text-ink-deep hover:bg-tint lg:hidden"
          >
            {open ? (
              <X className="h-5 w-5" aria-hidden />
            ) : (
              <Menu className="h-5 w-5" aria-hidden />
            )}
          </button>
        </div>

        {/* Right pill — auth + notifications */}
        <div className="hidden h-12 items-center gap-1 rounded-full bg-card py-1.5 pl-1.5 pr-1.5 shadow-chip sm:flex">
          {status === 'authenticated' && user ? (
            <>
              <NotificationBell />
              <div className="relative" ref={menuRef}>
                <AvatarButton onClick={() => setMenuOpen((v) => !v)} />
                {menuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-12 w-52 overflow-hidden rounded-xl border border-forest/10 bg-card shadow-chip"
                  >
                    <div className="border-b border-forest/10 px-4 py-3">
                      <p className="truncate text-sm font-semibold text-ink-deep">{user.name}</p>
                      <p className="truncate text-xs text-muted-grey">@{user.username}</p>
                    </div>
                    <Link
                      to="/create"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 px-4 py-2.5 text-sm text-ink-deep hover:bg-tint"
                    >
                      <ChefHat className="h-4 w-4" aria-hidden /> Share a recipe
                    </Link>
                    <Link
                      to={`/profile/${user.username}`}
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 px-4 py-2.5 text-sm text-ink-deep hover:bg-tint"
                    >
                      <UserRound className="h-4 w-4" aria-hidden /> Profile
                    </Link>
                    <Link
                      to="/my-recipes"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 px-4 py-2.5 text-sm text-ink-deep hover:bg-tint"
                    >
                      <NotebookPen className="h-4 w-4" aria-hidden /> My recipes
                    </Link>
                    <Link
                      to="/orders"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 px-4 py-2.5 text-sm text-ink-deep hover:bg-tint"
                    >
                      <ReceiptText className="h-4 w-4" aria-hidden /> My orders
                    </Link>
                    <Link
                      to="/kitchen"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 px-4 py-2.5 text-sm text-ink-deep hover:bg-tint"
                    >
                      <Store className="h-4 w-4" aria-hidden /> Kitchen dashboard
                    </Link>
                    <Link
                      to="/addresses"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 px-4 py-2.5 text-sm text-ink-deep hover:bg-tint"
                    >
                      <MapPin className="h-4 w-4" aria-hidden /> Saved addresses
                    </Link>
                    {user.role === 'ADMIN' && (
                      <Link
                        to="/admin"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2 px-4 py-2.5 text-sm text-ink-deep hover:bg-tint"
                      >
                        <ShieldCheck className="h-4 w-4" aria-hidden /> Admin panel
                      </Link>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={onLogout}
                      className="flex w-full cursor-pointer items-center gap-2 px-4 py-2.5 text-sm text-terracotta hover:bg-tint"
                    >
                      <LogOut className="h-4 w-4" aria-hidden /> Log out
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-full px-3.5 py-2 text-sm font-semibold text-ink-deep transition-colors hover:text-forest-deep"
              >
                Log in
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-1.5 rounded-full bg-forest-deep py-2 pl-4 pr-3.5 text-sm font-semibold text-white transition-colors hover:bg-forest-night"
              >
                Join free
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Mobile drawer */}
      {open && (
        <div className="px-6 pb-3 lg:hidden">
          <div className="max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-card border border-forest/10 bg-card p-4 shadow-chip">
            {status === 'authenticated' && user && (
              <div className="mb-2 flex items-center justify-between gap-3 border-b border-forest/10 pb-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink-deep">{user.name}</p>
                  <p className="truncate text-xs text-muted-grey">@{user.username}</p>
                </div>
                <NotificationBell onNavigate={closeMobile} />
              </div>
            )}

            <nav className="flex flex-col gap-0.5" aria-label="Mobile">
              {navLinks.map((link) => (
                <MobileLink key={link.to} to={link.to} end={link.end} onNavigate={closeMobile}>
                  {link.label}
                </MobileLink>
              ))}
            </nav>

            <div className="mt-4 border-t border-forest/10 pt-4">
              {status === 'authenticated' && user ? (
                <>
                  <Link to="/create" onClick={closeMobile} className="block">
                    <Button size="sm" className="w-full !bg-forest-deep hover:!bg-forest-night">
                      <ChefHat className="h-4 w-4" aria-hidden /> Share Recipe
                    </Button>
                  </Link>
                  <nav className="mt-2 flex flex-col gap-0.5" aria-label="Account">
                    <MobileAccountLink
                      to={`/profile/${user.username}`}
                      icon={UserRound}
                      onNavigate={closeMobile}
                    >
                      Profile
                    </MobileAccountLink>
                    <MobileAccountLink to="/my-recipes" icon={NotebookPen} onNavigate={closeMobile}>
                      My recipes
                    </MobileAccountLink>
                    <MobileAccountLink to="/orders" icon={ReceiptText} onNavigate={closeMobile}>
                      My orders
                    </MobileAccountLink>
                    <MobileAccountLink to="/kitchen" icon={Store} onNavigate={closeMobile}>
                      Kitchen dashboard
                    </MobileAccountLink>
                    <MobileAccountLink to="/addresses" icon={MapPin} onNavigate={closeMobile}>
                      Saved addresses
                    </MobileAccountLink>
                    {user.role === 'ADMIN' && (
                      <MobileAccountLink to="/admin" icon={ShieldCheck} onNavigate={closeMobile}>
                        Admin panel
                      </MobileAccountLink>
                    )}
                  </nav>
                  <button
                    type="button"
                    onClick={() => {
                      closeMobile();
                      void onLogout();
                    }}
                    className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-terracotta transition-colors hover:bg-tint"
                  >
                    <LogOut className="h-4 w-4 shrink-0" aria-hidden />
                    Log out
                  </button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link to="/login" onClick={closeMobile}>
                    <Button variant="outline" size="sm" className="w-full">
                      Log in
                    </Button>
                  </Link>
                  <Link to="/register" onClick={closeMobile}>
                    <Button
                      size="sm"
                      className="w-full !bg-forest-deep hover:!bg-forest-night"
                    >
                      Join free
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
