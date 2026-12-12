import { useEffect, useRef, useState, type ReactNode } from 'react';

export function StateSwap({
  stateKey,
  children,
  className = ''
}: {
  stateKey: string;
  children: ReactNode;
  className?: string;
}) {
  const [displayed, setDisplayed] = useState<{ key: string; node: ReactNode }>({
    key: stateKey,
    node: children
  });
  const [phase, setPhase] = useState<'idle' | 'exit' | 'enter'>('idle');
  const firstRef = useRef(true);

  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    if (stateKey === displayed.key) {
      setDisplayed({ key: stateKey, node: children });
      return;
    }

    setPhase('exit');
    const t = window.setTimeout(() => {
      setDisplayed({ key: stateKey, node: children });
      setPhase('enter');
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => setPhase('idle'));
      });
    }, 150);
    return () => window.clearTimeout(t);
  }, [stateKey, children, displayed.key]);

  const cls = phase === 'exit' ? 'is-exit' : phase === 'enter' ? 'is-enter-start' : '';

  return <span className={`t-text-swap ${cls} ${className}`}>{displayed.node}</span>;
}
