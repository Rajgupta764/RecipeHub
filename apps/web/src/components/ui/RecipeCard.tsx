import { ChefHat, Clock, Heart, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SmartImage } from './SmartImage';

export interface RecipeCardData {
  id: string;
  slug: string;
  title: string;
  category?: string;
  imageUrl?: string;
  totalMin?: number;
  servings?: number;
  authorName?: string;
  authorAvatar?: string;
  rating?: number;
  ratingCount?: number;
  isVeg?: boolean;
  isPrivate?: boolean;
  match?: { percent: number; matched: number; total: number; missing: string[] };
}

interface RecipeCardProps {
  recipe: RecipeCardData;
  onToggleSave?: () => void;
  saved?: boolean;
}

export function RecipeCard({ recipe, onToggleSave, saved = false }: RecipeCardProps) {
  return (
    <article className="group overflow-hidden rounded-card border border-forest/10 bg-card transition-all duration-150 hover:-translate-y-0.5 hover:shadow-soft">
      <Link to={`/recipes/${recipe.slug}`} className="block">
        <div className="relative h-48 overflow-hidden bg-tint">
          {recipe.imageUrl ? (
            <SmartImage
              src={recipe.imageUrl}
              alt={recipe.title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
              fallbackIcon={<ChefHat className="h-9 w-9" aria-hidden />}
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted-grey">
              <ChefHat className="h-8 w-8 text-forest/30" aria-hidden />
              No photo yet
            </div>
          )}
          {recipe.match && (
            <span className="absolute right-3 top-3 rounded-full bg-forest-deep px-3 py-1 text-xs font-semibold text-white">
              {recipe.match.percent}% match
            </span>
          )}
          {recipe.isPrivate && (
            <span className="absolute left-3 top-3 rounded-full bg-forest-deep px-3 py-1 text-xs font-semibold text-white">
              Private
            </span>
          )}
          {recipe.isVeg !== undefined && (
            <span
              className={`absolute bottom-3 left-3 h-3 w-3 rounded-full border-2 ${
                recipe.isVeg ? 'border-veg bg-veg' : 'border-terracotta bg-terracotta'
              }`}
              title={recipe.isVeg ? 'Vegetarian' : 'Non-vegetarian'}
              aria-label={recipe.isVeg ? 'Vegetarian' : 'Non-vegetarian'}
            />
          )}
        </div>
      </Link>

      <div className="p-4">
        {recipe.category && <p className="eyebrow mb-1">{recipe.category}</p>}
        <Link to={`/recipes/${recipe.slug}`}>
          <h3 className="line-clamp-1 font-heading text-lg font-semibold text-ink-deep transition-colors hover:text-accent-green">
            {recipe.title}
          </h3>
        </Link>

        <div className="mt-2 flex items-center gap-3 text-xs text-muted-grey">
          {recipe.totalMin !== undefined && (
            <span className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" aria-hidden /> {recipe.totalMin} min
            </span>
          )}
          {recipe.servings !== undefined && (
            <span className="flex items-center gap-1">
              <Users className="h-3.5 w-3.5" aria-hidden /> Serves {recipe.servings}
            </span>
          )}
          {recipe.rating !== undefined && (
            <span className="flex items-center gap-1 text-ink-deep">
              <StarInline /> {recipe.rating.toFixed(1)}
              {recipe.ratingCount !== undefined && (
                <span className="text-muted-grey">({recipe.ratingCount})</span>
              )}
            </span>
          )}
        </div>

        {recipe.match && (
          <p className="mt-2 truncate rounded-lg bg-tint px-2 py-1 text-xs text-muted-grey">
            <span className="text-veg">
              ✓ {recipe.match.matched}/{recipe.match.total} ingredients
            </span>
            {recipe.match.missing.length > 0 && (
              <span> · needs: {recipe.match.missing.join(', ')}</span>
            )}
          </p>
        )}

        <div className="mt-3 flex items-center justify-between border-t border-forest/10 pt-3">
          <div className="flex min-w-0 items-center gap-2">
            {recipe.authorAvatar ? (
              <img
                src={recipe.authorAvatar}
                alt=""
                className="h-6 w-6 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-tint text-[10px] font-semibold text-forest-deep">
                {(recipe.authorName ?? '?').charAt(0).toUpperCase()}
              </span>
            )}
            <span className="truncate text-xs font-medium text-ink-deep">{recipe.authorName}</span>
          </div>
          {onToggleSave && (
            <button
              type="button"
              aria-label={saved ? 'Remove from saved' : 'Save recipe'}
              onClick={onToggleSave}
              className="cursor-pointer rounded-full p-1.5 text-muted-grey transition-colors duration-150 hover:bg-tint hover:text-terracotta"
            >
              <Heart
                className={`h-4 w-4 ${saved ? 'fill-terracotta text-terracotta' : ''}`}
                aria-hidden
              />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function StarInline() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-accent-green text-accent-green" aria-hidden>
      <path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7.1L12 17.3 5.8 21l1.6-7.1L2 9.2l7.1-.6L12 2z" />
    </svg>
  );
}
