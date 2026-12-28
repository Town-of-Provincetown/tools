import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger-ghost';

const kinds: Record<Variant, string | undefined> = {
  primary: 'primary',
  secondary: undefined,
  ghost: 'quiet',
  'danger-ghost': 'danger'
};

export function Button({
  variant = 'secondary',
  size = 'md',
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' }) {
  return (
    <button
      type={type}
      className="wb-button"
      data-kind={kinds[variant]}
      data-size={size === 'sm' ? 'compact' : undefined}
      {...rest}
    />
  );
}
