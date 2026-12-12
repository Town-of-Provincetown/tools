import type { ReactNode } from 'react';

type CalloutTone = 'info' | 'success' | 'warning' | 'danger';

const toneClasses: Record<CalloutTone, string> = {
  info: 'bg-[var(--primary-tint)] border-[#cbd7f6] text-[#243b7a]',
  success: 'bg-[var(--open-bg)] border-[#bfe4cf] text-[#194d34]',
  warning: 'bg-[var(--pending-bg)] border-[#f3dcab] text-[#664106]',
  danger: 'bg-[var(--danger-bg)] border-[var(--danger-border)] text-[#7f171d]'
};

export function Callout({
  tone = 'info',
  title,
  children,
  actions
}: {
  tone?: CalloutTone;
  title?: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className={`rounded-[6px] border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${toneClasses[tone]}`}>
      <div className="space-y-0.5">
        {title && <div className="text-sm font-semibold text-[var(--ink)]">{title}</div>}
        {children && <div className="text-[13px] leading-relaxed">{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
