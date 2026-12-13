import { Users } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';

export function CommunityPage() {
  return (
    <div className="container-page section">
      <p className="eyebrow">— Community</p>
      <h1 className="mt-2 text-3xl font-semibold lg:text-4xl">From kitchens like yours</h1>
      <div className="mt-10">
        <EmptyState
          icon={<Users className="h-12 w-12" />}
          title="The feed is warming up"
          description="Likes, comments, ratings, follows and “I Tried This Recipe” posts land in Phase 5."
        />
      </div>
    </div>
  );
}
