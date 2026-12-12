import { useEffect, useState, type ReactNode } from 'react';
import { Button } from './Button';

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  wide = false,
  footer,
  children
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  wide?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const [rendered, setRendered] = useState(open);
  const [phase, setPhase] = useState<'enter' | 'open' | 'closing'>(open ? 'open' : 'enter');

  useEffect(() => {
    if (open) {
      setRendered(true);
      const raf = window.requestAnimationFrame(() => setPhase('open'));
      return () => window.cancelAnimationFrame(raf);
    }
    if (rendered) {
      setPhase('closing');
      const t = window.setTimeout(() => {
        setRendered(false);
        setPhase('enter');
      }, 155);
      return () => window.clearTimeout(t);
    }
  }, [open, rendered]);

  useEffect(() => {
    if (!rendered) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rendered, onClose]);

  if (!rendered) return null;

  const stateClass = phase === 'open' ? 'is-open' : phase === 'closing' ? 'is-closing' : '';

  return (
    <div
      className={`t-modal-backdrop fixed inset-0 z-50 bg-[#14181f]/50 flex items-center justify-center p-2 sm:p-4 ${stateClass}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`t-modal ${stateClass} w-full ${wide ? 'max-w-[920px]' : 'max-w-[540px]'} max-h-[calc(100vh-2rem)] flex flex-col rounded-[8px] border border-[var(--border)] bg-[var(--surface)] shadow-xl overflow-hidden`}
      >
        <div className="px-4.5 py-3.5 border-b border-[var(--border)] flex items-start justify-between gap-3">
          <div>
            <h2 className="m-0 text-base font-bold text-[var(--ink)]">{title}</h2>
            {subtitle && <p className="m-0 mt-0.5 text-[13px] text-[var(--mute)]">{subtitle}</p>}
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close modal">
            Close
          </Button>
        </div>
        <div className="p-4.5 overflow-y-auto">{children}</div>
        {footer && (
          <div className="px-4.5 py-3 border-t border-[var(--border)] bg-[var(--surface-subtle)] flex flex-wrap justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
