import type { ToastItem } from '../../state/AppContext';

export function ToastViewport({ toasts }: { toasts: ToastItem[] }) {
  return (
    <div className="wb-messages" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} role="status" className="wb-feedback">
          {t.message}
        </div>
      ))}
    </div>
  );
}
