import { UserRound } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';

export function ProfilePage() {
  return (
    <div className="container-page section">
      <p className="eyebrow">— Profile</p>
      <h1 className="mt-2 text-3xl font-semibold lg:text-4xl">Your kitchen identity</h1>
      <div className="mt-10">
        <EmptyState
          icon={<UserRound className="h-12 w-12" />}
          title="Profiles arrive in Phase 2"
          description="Avatar, bio, cooking interests, followers and your uploaded recipes will live here."
        />
      </div>
    </div>
  );
}
