import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  Camera,
  ChefHat,
  Heart,
  LogOut,
  MessageSquare,
  Menu,
  NotebookPen,
  Search,
  Star,
  UserPlus,
  UserRound,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../features/auth/authStore';
import { listNotifications, type NotificationView } from '../../lib/social';
import { Button } from '../ui/Button';
import { PillNav, type PillNavItem } from '../ui/PillNav';

const navItems: PillNavItem[] = [
  { to: '/', label: 'Discover', end: true },
  { to: '/search', label: 'Search' },
  { to: '/planner', label: 'Planner' },
  { to: '/community', label: 'Community' },
];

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
      className="cursor-pointer overflow-hidden rounded-full ring-2 ring-sage transition-shadow hover:ring-forest"
    >
      {user.avatarUrl ? (
        <img src={user.avatarUrl} alt="" className="h-9 w-9 object-cover" />
      ) : (
        <span className="flex h-9 w-9 items-center justify-center bg-forest text-xs font-semibold text-cream">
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
};

function notificationText(notification: NotificationView): string {
  const recipePart = notification.recipe ? `“${notification.recipe.title}”` : 'your recipe';
  switch (notification.type) {
    case 'LIKE':
      return `${notification.actor.name} liked ${recipePart}`;
    case 'COMMENT':
      return `${notification.actor.name} commented on ${recipePart}`;
    case 'RATING':
      return `${notification.actor.name} rated ${recipePart} ${notification.stars}★`;
    case 'ATTEMPT':
      return `${notification.actor.name} tried ${recipePart}`;
    case 'FOLLOW':
      return `${notification.actor.name} started following you`;
  }
}

function NotificationBell() {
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
        className="relative cursor-pointer rounded-full p-2 text-ink transition-colors hover:bg-sage"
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
        <div className="absolute right-0 top-12 max-h-[70vh] w-80 overflow-y-auto rounded-xl border border-line bg-card shadow-soft">
          <div className="border-b border-line px-4 py-3">
            <p className="text-sm font-semibold text-ink">Notifications</p>
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted">
              Nothing yet — likes and comments on your recipes show up here.
            </p>
          ) : (
            <ul>
              {items.map((notification) => {
                const Icon = notificationIcons[notification.type];
                const to = notification.recipe
                  ? `/recipes/${notification.recipe.slug}`
                  : `/profile/${notification.actor.username}`;
                return (
                  <li key={notification.id} className="border-b border-line last:border-0">
                    <Link
                      to={to}
                      onClick={() => setOpen(false)}
                      className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-sage"
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sage text-forest">
                        <Icon className="h-4 w-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm leading-snug text-ink">
                          {notificationText(notification)}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted">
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

export function NavBar() {
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const user = useAuth((s) => s.user);
  const status = useAuth((s) => s.status);
  const logout = useAuth((s) => s.logout);
  const navigate = useNavigate();
  const menuRef = useRef<HTMLDivElement>(null);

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
    await logout();
    navigate('/');
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-card/95 backdrop-blur">
      <div className="container-page flex h-16 items-center justify-between gap-4 lg:h-[72px]">
        <Link to="/" className="flex items-center gap-2.5" aria-label="RecipeHub home">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-forest text-cream">
            <ChefHat className="h-5 w-5" aria-hidden />
          </span>
          <span className="font-heading text-xl font-semibold text-forest">RecipeHub</span>
        </Link>

        <PillNav items={navItems} className="hidden md:block" />

        <div className="flex items-center gap-2">
          <Link
            to="/search"
            aria-label="Search recipes"
            className="hidden rounded-full p-2 text-ink transition-colors duration-150 hover:bg-sage sm:block"
          >
            <Search className="h-5 w-5" aria-hidden />
          </Link>

          {status === 'authenticated' && user ? (
            <>
              <Link to="/create" className="hidden sm:block">
                <Button size="sm">
                  <ChefHat className="h-4 w-4" aria-hidden /> Share Recipe
                </Button>
              </Link>
              <NotificationBell />
              <div className="relative" ref={menuRef}>
                <AvatarButton onClick={() => setMenuOpen((v) => !v)} />
                {menuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-12 w-52 overflow-hidden rounded-xl border border-line bg-card shadow-soft"
                  >
                    <div className="border-b border-line px-4 py-3">
                      <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                      <p className="truncate text-xs text-muted">@{user.username}</p>
                    </div>
                    <Link
                      to={`/profile/${user.username}`}
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 px-4 py-2.5 text-sm text-ink hover:bg-sage"
                    >
                      <UserRound className="h-4 w-4" aria-hidden /> Profile
                    </Link>
                    <Link
                      to="/my-recipes"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 px-4 py-2.5 text-sm text-ink hover:bg-sage"
                    >
                      <NotebookPen className="h-4 w-4" aria-hidden /> My recipes
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={onLogout}
                      className="flex w-full cursor-pointer items-center gap-2 px-4 py-2.5 text-sm text-terracotta hover:bg-sage"
                    >
                      <LogOut className="h-4 w-4" aria-hidden /> Log out
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <Link to="/login" className="hidden sm:block">
                <Button variant="ghost" size="sm">
                  Log in
                </Button>
              </Link>
              <Link to="/register" className="hidden sm:block">
                <Button size="sm">Join free</Button>
              </Link>
            </>
          )}

          <button
            type="button"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="cursor-pointer rounded-full p-2 text-ink hover:bg-sage md:hidden"
          >
            {open ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-line bg-card px-4 py-4 md:hidden">
          <PillNav
            items={navItems}
            ariaLabel="Mobile"
            orientation="vertical"
            onNavigate={() => setOpen(false)}
          />
          <div className="mt-4 flex gap-2 px-2">
            {status === 'authenticated' && user ? (
              <>
                <Link to="/create" onClick={() => setOpen(false)} className="flex-1">
                  <Button size="sm" className="w-full">
                    <ChefHat className="h-4 w-4" aria-hidden /> Share Recipe
                  </Button>
                </Link>
                <Link
                  to={`/profile/${user.username}`}
                  onClick={() => setOpen(false)}
                  className="flex-1"
                >
                  <Button variant="outline" size="sm" className="w-full">
                    Profile
                  </Button>
                </Link>
                <Link to="/my-recipes" onClick={() => setOpen(false)} className="flex-1">
                  <Button variant="ghost" size="sm" className="w-full">
                    My recipes
                  </Button>
                </Link>
                <Button
                  size="sm"
                  variant="ghost"
                  className="flex-1"
                  onClick={() => {
                    setOpen(false);
                    void onLogout();
                  }}
                >
                  Log out
                </Button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setOpen(false)} className="flex-1">
                  <Button variant="outline" size="sm" className="w-full">
                    Log in
                  </Button>
                </Link>
                <Link to="/register" onClick={() => setOpen(false)} className="flex-1">
                  <Button size="sm" className="w-full">
                    Join free
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
