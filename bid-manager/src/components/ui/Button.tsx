import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger-ghost';
type Size = 'sm' | 'md';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  children: ReactNode;
}

const variantClasses: Record<Variant, string> = {
  primary:
    'bg-[var(--primary)] border-[var(--primary)] text-[var(--primary-ink)] hover:bg-[var(--primary-hover)] hover:border-[var(--primary-hover)]',
  secondary:
    'bg-[var(--surface)] border-[var(--border-strong)] text-[var(--ink)] hover:bg-[var(--surface-subtle)] hover:border-[var(--primary)]',
  ghost:
    'bg-transparent border-transparent text-[var(--mute)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]',
  'danger-ghost':
    'bg-transparent border-transparent text-[var(--danger-ink)] hover:bg-[var(--danger-bg)]'
};

const sizeClasses: Record<Size, string> = {
  sm: 'min-h-[30px] px-2.5 py-1 text-xs',
  md: 'min-h-[36px] px-3.5 py-1.5 text-[13px]'
};

export function Button({
  variant = 'secondary',
  size = 'md',
  type = 'button',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 rounded-[var(--wb-round)] border font-semibold leading-tight whitespace-nowrap cursor-pointer transition-colors duration-[var(--ppc-change)] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] disabled:opacity-50 disabled:cursor-not-allowed ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
