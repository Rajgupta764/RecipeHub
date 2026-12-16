import { useMutation, useQueryClient } from '@tanstack/react-query';
import { UserCheck, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../features/auth/authStore';
import { api } from '../../lib/api';
import { Button } from './Button';

interface FollowButtonProps {
  userId: string;
  initialFollowing?: boolean;
  isOwner?: boolean;
}

/** DESIGN §6 #7 follow action — idempotent toggle against /users/:id/follow. */
export function FollowButton({ userId, initialFollowing = false, isOwner = false }: FollowButtonProps) {
  const status = useAuth((s) => s.status);
  const queryClient = useQueryClient();
  const [following, setFollowing] = useState(initialFollowing);
  const [seenInitial, setSeenInitial] = useState(initialFollowing);

  // Adjust local state when the server value changes (refetch, follow elsewhere).
  if (seenInitial !== initialFollowing) {
    setSeenInitial(initialFollowing);
    setFollowing(initialFollowing);
  }

  const mutation = useMutation({
    mutationFn: async (next: boolean) => {
      const res = next
        ? await api.post<{ following: boolean }>(`/users/${userId}/follow`)
        : await api.delete<{ following: boolean }>(`/users/${userId}/follow`);
      return res.data.following;
    },
    onSuccess: (next) => {
      setFollowing(next);
      // refresh follower counts wherever they render (popular cooks, etc.)
      void queryClient.invalidateQueries({ queryKey: ['popular-cooks'] });
    },
  });

  if (isOwner) return null;
  if (status === 'anonymous') {
    return (
      <Link to="/login">
        <Button size="sm" variant="outline">
          <UserPlus className="h-4 w-4" aria-hidden /> Follow
        </Button>
      </Link>
    );
  }

  return (
    <Button
      size="sm"
      variant={following ? 'ghost' : 'outline'}
      loading={mutation.isPending}
      onClick={() => mutation.mutate(!following)}
    >
      {following ? (
        <>
          <UserCheck className="h-4 w-4" aria-hidden /> Following
        </>
      ) : (
        <>
          <UserPlus className="h-4 w-4" aria-hidden /> Follow
        </>
      )}
    </Button>
  );
}
