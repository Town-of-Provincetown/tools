import type { ReactNode } from 'react';
import type { Tone } from '../../utils/format';

const toneStyles: Record<Tone, string> = {
  open: 'bg-[var(--open-bg)] text-[var(--open-ink)]',
  pending: 'bg-[var(--pending-bg)] text-[var(--pending-ink)]',
  closed: 'bg-[var(--closed-bg)] text-[var(--closed-ink)]',
  info: 'bg-[var(--primary-tint)] text-[var(--primary)]',
  danger: 'bg-[var(--danger-bg)] text-[var(--danger-ink)]'
};

export function Pill({
  tone = 'closed',
  children,
  className = ''
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold leading-snug whitespace-nowrap ${toneStyles[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
