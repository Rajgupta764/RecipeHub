import { Star } from 'lucide-react';

interface TestimonialCardProps {
  quote: string;
  name: string;
  role: string;
  avatarUrl?: string | null;
  stars?: number;
}

export function TestimonialCard({ quote, name, role, avatarUrl, stars = 5 }: TestimonialCardProps) {
  const filled = Math.min(Math.max(Math.round(stars), 1), 5);
  return (
    <figure className="flex h-full flex-col rounded-card border border-forest/10 bg-card p-6 shadow-soft">
      <div className="flex gap-0.5" aria-label={`${filled} out of 5 stars`}>
        {Array.from({ length: 5 }, (_, i) => (
          <Star
            key={i}
            className={`h-4 w-4 ${i < filled ? 'fill-accent-green text-accent-green' : 'text-forest/20'}`}
            aria-hidden
          />
        ))}
      </div>
      <blockquote className="mt-4 flex-1 text-sm leading-relaxed text-ink">“{quote}”</blockquote>
      <figcaption className="mt-5 flex items-center gap-3 border-t border-forest/10 pt-4">
        {avatarUrl ? (
          <img src={avatarUrl} alt="" className="h-10 w-10 rounded-full object-cover" />
        ) : (
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-tint font-heading text-sm font-semibold text-forest-deep">
            {name.charAt(0).toUpperCase()}
          </span>
        )}
        <span>
          <span className="block text-sm font-semibold text-ink-deep">{name}</span>
          <span className="block text-xs text-muted-grey">{role}</span>
        </span>
      </figcaption>
    </figure>
  );
}
