import type { ReactNode } from 'react';

export function Callout({
  tone = 'info',
  title,
  children,
  actions
}: {
  tone?: 'info' | 'warning';
  title?: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="wb-notice" data-kind={tone === 'warning' ? 'warn' : undefined}>
      <div className="wb-row wb-between">
        <div>
          {title && <strong>{title}</strong>}
          {children && <p>{children}</p>}
        </div>
        {actions && <div className="wb-row">{actions}</div>}
      </div>
    </div>
  );
}
