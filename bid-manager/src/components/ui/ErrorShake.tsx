import { useEffect, useState, type ReactNode } from 'react';

export function ErrorShake({
  error,
  shakeKey,
  children
}: {
  error: string | null;
  shakeKey: number;
  children: ReactNode;
}) {
  const [shaking, setShaking] = useState(false);

  useEffect(() => {
    if (!error || shakeKey === 0) return;
    setShaking(false);
    const raf = window.requestAnimationFrame(() => setShaking(true));
    const timer = window.setTimeout(() => setShaking(false), 380);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [error, shakeKey]);

  return (
    <div className={`t-input-wrap ${error ? 'is-error' : ''}`}>
      <div className={`t-input rounded-[6px] ${shaking ? 'is-shaking' : ''}`}>{children}</div>
      {error && (
        <p role="alert" className="t-error-msg m-0 mt-1.5">
          {error}
        </p>
      )}
    </div>
  );
}
