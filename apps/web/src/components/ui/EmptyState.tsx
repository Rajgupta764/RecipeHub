import type { ReactNode } from 'react';
import { Button } from './Button';

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ icon, title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-panel border border-dashed border-forest/10 bg-card/60 px-6 py-16 text-center">
      {icon && <div className="mb-4 text-sand" aria-hidden>{icon}</div>}
      <h3 className="font-heading text-xl font-semibold text-forest-deep">{title}</h3>
      {description && <p className="mt-2 max-w-md text-sm text-muted-grey">{description}</p>}
      {actionLabel && onAction && (
        <Button className="mt-6" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
