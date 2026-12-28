import { useQuery } from '@tanstack/react-query';
import { ChefHat, MapPin, Store } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Skeleton } from '../../components/ui/Skeleton';
import { fetchKitchens, formatINR } from '../../lib/marketplace';

/** P9 — browse the cloud kitchens (public). */
export function KitchensPage() {
  const kitchensQuery = useQuery({
    queryKey: ['kitchens'],
    queryFn: fetchKitchens,
    staleTime: 60_000,
  });

  return (
    <>
      <PageHeader
        eyebrow="Cloud kitchens"
        title={
          <>
            Food from our <span className="italic text-accent-green">cloud kitchens</span>
          </>
        }
        description="Home-run kitchens packing hot, fresh food. Browse the menu, pay cash on delivery and track your order live."
        crumbs={[{ label: 'Kitchens' }]}
      />

      <div className="container-page section">
        <div className="mb-8 flex flex-col items-start justify-between gap-4 rounded-card border border-forest/10 bg-card p-5 shadow-soft sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-tint text-accent-green">
              <ChefHat className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <h2 className="font-heading text-lg font-semibold text-forest-deep">
                Run a home kitchen?
              </h2>
              <p className="mt-0.5 text-sm text-muted-grey">
                Create your kitchen, add dishes and take COD orders once an admin approves
                it.
              </p>
            </div>
          </div>
          <Link to="/kitchen" className="shrink-0">
            <Button size="sm">Open your kitchen</Button>
          </Link>
        </div>

        {kitchensQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-80 w-full rounded-card" />
            ))}
          </div>
        ) : kitchensQuery.isError ? (
          <EmptyState
            icon={<Store className="h-10 w-10" aria-hidden />}
            title="Couldn't load the kitchens"
            description="The kitchen list failed to load — try again in a moment."
            actionLabel="Retry"
            onAction={() => kitchensQuery.refetch()}
          />
        ) : (kitchensQuery.data ?? []).length === 0 ? (
          <EmptyState
            icon={<ChefHat className="h-10 w-10" aria-hidden />}
            title="No kitchens open yet"
            description="Cloud kitchens will appear here as soon as they are approved and open."
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {(kitchensQuery.data ?? []).map((kitchen) => (
              <Link
                key={kitchen.id}
                to={`/kitchens/${kitchen.slug}`}
                className="group flex flex-col overflow-hidden rounded-card border border-forest/10 bg-card shadow-soft transition-shadow hover:shadow-chip"
              >
                <div className="relative h-44 overflow-hidden bg-sage">
                  {kitchen.imageUrl && (
                    <img
                      src={kitchen.imageUrl}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  )}
                  <span
                    className={`absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-semibold ${
                      kitchen.isOpen ? 'bg-card text-veg' : 'bg-card text-terracotta'
                    }`}
                  >
                    {kitchen.isOpen ? 'Open now' : 'Closed'}
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h2 className="font-heading text-xl font-semibold text-forest-deep">{kitchen.name}</h2>
                  <p className="mt-1 flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.1em] text-muted-grey">
                    <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {kitchen.area} · by @{kitchen.owner.username}
                  </p>
                  {kitchen.tagline && (
                    <p className="mt-2 text-sm leading-relaxed text-muted-grey">{kitchen.tagline}</p>
                  )}
                  <div className="mt-auto flex items-center justify-between pt-4 text-sm">
                    <span className="font-semibold text-forest-deep">
                      {kitchen.dishCount} dish{kitchen.dishCount === 1 ? '' : 'es'}
                      {kitchen.minPriceCents !== null ? ` · from ${formatINR(kitchen.minPriceCents)}` : ''}
                    </span>
                    <span className="font-semibold text-accent-green group-hover:underline">See menu →</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
