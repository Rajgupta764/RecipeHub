import { Salad } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { SearchBar } from '../../components/ui/SearchBar';

export function SearchPage() {
  return (
    <div className="container-page section">
      <p className="eyebrow">— What's in my kitchen</p>
      <h1 className="mt-2 text-3xl font-semibold lg:text-4xl">Cook with what you have</h1>
      <p className="mt-3 max-w-xl text-muted">
        Add your available ingredients — we'll rank recipes by match percentage and show exactly
        what's missing.
      </p>

      <div className="mt-8 max-w-2xl">
        <SearchBar
          placeholder="e.g. potato, onion, tomato, rice…"
          aria-label="Enter your ingredients"
          value=""
          onChange={() => undefined}
          onClear={() => undefined}
        />
      </div>

      <div className="mt-12">
        <EmptyState
          icon={<Salad className="h-12 w-12" />}
          title="Your kitchen is ready"
          description="Type a few ingredients above to see matching recipes. The full matching engine arrives in Phase 4."
        />
      </div>
    </div>
  );
}
