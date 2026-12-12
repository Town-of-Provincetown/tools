import type { ReactNode } from 'react';

export function EmptyState({
  title,
  description,
  action
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="text-center px-5 py-8 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] space-y-2">
      <h3 className="m-0 text-[15px] font-semibold text-[var(--ink)]">{title}</h3>
      <p className="m-0 text-[13px] text-[var(--mute)]">{description}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
