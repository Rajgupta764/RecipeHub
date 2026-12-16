import { NavLink } from 'react-router-dom';

export interface PillNavItem {
  to: string;
  label: string;
  end?: boolean;
}

interface PillNavProps {
  items: PillNavItem[];
  ariaLabel?: string;
  className?: string;
  onNavigate?: () => void;
  orientation?: 'horizontal' | 'vertical';
}

export function PillNav({
  items,
  ariaLabel = 'Primary',
  className = '',
  onNavigate,
  orientation = 'horizontal',
}: PillNavProps) {
  const isHorizontal = orientation === 'horizontal';

  return (
    <nav aria-label={ariaLabel} className={className}>
      <ul className={isHorizontal ? 'flex items-center gap-1' : 'flex flex-col gap-1'}>
        {items.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.end}
              onClick={onNavigate}
              className={({ isActive }) =>
                `font-medium transition-colors duration-150 ${
                  isHorizontal
                    ? `rounded-full px-4 py-1.5 text-sm ${
                        isActive
                          ? 'bg-forest text-cream'
                          : 'text-ink-deep hover:bg-tint hover:text-forest-deep'
                      }`
                    : `block rounded-xl px-4 py-3 text-sm ${
                        isActive
                          ? 'bg-forest text-cream'
                          : 'text-ink-deep hover:bg-tint hover:text-forest-deep'
                      }`
                }`
              }
            >
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
