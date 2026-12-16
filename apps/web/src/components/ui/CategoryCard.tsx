import { Utensils } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SmartImage } from './SmartImage';

interface CategoryCardProps {
  name: string;
  to: string;
  imageUrl?: string | null;
  icon?: LucideIcon;
}

/** Round category tile — photo when available, leaf-green icon otherwise. */
export function CategoryCard({ name, to, imageUrl, icon: Icon = Utensils }: CategoryCardProps) {
  return (
    <Link to={to} className="group flex w-full flex-col items-center gap-3">
      <span className="relative block h-28 w-28 overflow-hidden rounded-full border border-forest/10 bg-card shadow-soft transition-transform duration-200 group-hover:-translate-y-1 lg:h-36 lg:w-36">
        {imageUrl ? (
          <SmartImage
            src={imageUrl}
            alt=""
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110"
            fallbackIcon={<Icon className="h-9 w-9" aria-hidden />}
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center bg-tint text-accent-green transition-transform duration-300 group-hover:scale-110">
            <Icon className="h-9 w-9" aria-hidden />
          </span>
        )}
      </span>
      <span className="text-center font-heading text-base font-semibold text-ink-deep transition-colors group-hover:text-accent-green lg:text-lg">
        {name}
      </span>
    </Link>
  );
}
