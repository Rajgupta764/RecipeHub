import { CalendarDays } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';

export function PlannerPage() {
  return (
    <div className="container-page section">
      <p className="eyebrow">— Weekly planner</p>
      <h1 className="mt-2 text-3xl font-semibold lg:text-4xl">Plan the week, skip the stress</h1>
      <div className="mt-10">
        <EmptyState
          icon={<CalendarDays className="h-12 w-12" />}
          title="No meals planned yet"
          description="The 7-day grid, click-to-add meal slots and automatic grocery lists arrive in Phase 6."
        />
      </div>
    </div>
  );
}
