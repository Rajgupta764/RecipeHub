import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface CreatorCardProps {
  name: string;
  username?: string;
  avatarUrl?: string | null;
  meta?: string;
  action?: ReactNode;
  /** Horizontal (default) rows for sidebars; compact keeps them dense. */
  variant?: 'horizontal' | 'vertical';
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

/** DESIGN §6 #7 — avatar, name, sub meta, follow action. */
export function CreatorCard({
  name,
  username,
  avatarUrl,
  meta,
  action,
  variant = 'horizontal',
}: CreatorCardProps) {
  const profileLink = username ? `/profile/${username}` : undefined;

  const avatar = avatarUrl ? (
    <img src={avatarUrl} alt="" className="h-11 w-11 rounded-full object-cover" />
  ) : (
    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-tint font-semibold text-forest-deep">
      {initials(name)}
    </span>
  );

  const identity = (
    <div className="min-w-0 flex-1">
      <p className="truncate font-semibold text-ink-deep">{name}</p>
      {meta && <p className="truncate text-sm text-muted-grey">{meta}</p>}
    </div>
  );

  if (variant === 'vertical') {
    return (
      <div className="flex flex-col items-center rounded-card border border-forest/10 bg-card p-5 text-center">
        {profileLink ? (
          <Link to={profileLink} aria-label={`${name}'s profile`}>
            {avatar}
          </Link>
        ) : (
          avatar
        )}
        <div className="mt-3">{identity}</div>
        {action && <div className="mt-3">{action}</div>}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-card border border-forest/10 bg-card p-4">
      {profileLink ? (
        <Link to={profileLink} aria-label={`${name}'s profile`} className="shrink-0">
          {avatar}
        </Link>
      ) : (
        avatar
      )}
      {identity}
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
