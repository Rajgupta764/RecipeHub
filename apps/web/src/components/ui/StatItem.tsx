import type { LucideIcon } from 'lucide-react';

interface StatItemProps {
  icon: LucideIcon;
  value: string | number;
  label: string;
  className?: string;
}

/** Icon (leaf green) + Inter-bold value + muted label — the hero stats pattern. */
export function StatItem({ icon: Icon, value, label, className = '' }: StatItemProps) {
  return (
    <div className={className}>
      <Icon className="h-5 w-5 text-accent-green" aria-hidden />
      <p className="mt-2 font-sans text-[26px] font-bold leading-none tracking-tight text-ink-deep lg:text-[28px]">
        {value}
      </p>
      <p className="mt-1.5 text-sm font-normal text-muted-grey">{label}</p>
    </div>
  );
}
