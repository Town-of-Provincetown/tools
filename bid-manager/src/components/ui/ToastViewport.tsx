import { useEffect, useState } from 'react';
import type { ToastItem } from '../../state/AppContext';
import { SuccessCheck } from './SuccessCheck';

function ToastBubble({ item, onDismiss }: { item: ToastItem; onDismiss: (id: string) => void }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setOpen(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  return (
    <div
      role="status"
      onClick={() => onDismiss(item.id)}
      className={`t-toast ${open ? 'is-open' : ''} pointer-events-auto cursor-pointer flex items-center gap-2 rounded-[6px] bg-[#14181f] text-white px-3.5 py-2.5 text-[13px] font-medium shadow-lg`}
    >
      {item.tone === 'success' && <SuccessCheck className="w-4 h-4 text-[#4ade80] shrink-0" />}
      <span>{item.message}</span>
    </div>
  );
}

export function ToastViewport({
  toasts,
  onDismiss
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="fixed right-4 bottom-4 z-[60] flex flex-col gap-2 max-w-[calc(100vw-2rem)] pointer-events-none"
    >
      {toasts.map((t) => (
        <ToastBubble key={t.id} item={t} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
