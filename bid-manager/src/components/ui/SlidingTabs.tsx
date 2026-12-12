import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';

export interface SlidingTabItem<T extends string = string> {
  id: T;
  label: string;
  count?: number;
  badge?: ReactNode;
}

export function SlidingTabs<T extends string>({
  items,
  activeId,
  onChange,
  ariaLabel,
  className = ''
}: {
  items: Array<SlidingTabItem<T>>;
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  const barRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const mountedRef = useRef(false);

  const positionPill = useCallback((instant: boolean) => {
    const pill = pillRef.current;
    const activeBtn = tabRefs.current[activeId];
    if (!pill || !activeBtn) return;

    if (instant) {
      pill.style.transition = 'none';
    }
    pill.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
    pill.style.width = `${activeBtn.offsetWidth}px`;
    if (instant) {
      void pill.offsetWidth;
      pill.style.transition = '';
    }
  }, [activeId]);

  useLayoutEffect(() => {
    positionPill(!mountedRef.current);
    mountedRef.current = true;
  }, [positionPill, items]);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => positionPill(true));
    ro.observe(bar);
    return () => ro.disconnect();
  }, [positionPill]);

  return (
    <div ref={barRef} className={`t-tabs ${className}`} role="tablist" aria-label={ariaLabel}>
      <span ref={pillRef} className="t-tabs-pill" aria-hidden="true" />
      {items.map((item) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            ref={(el) => {
              tabRefs.current[item.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            className="t-tab"
            onClick={() => onChange(item.id)}
          >
            <span>{item.label}</span>
            {item.count != null && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-xs font-semibold ${
                  isActive
                    ? 'bg-[var(--primary-tint)] text-[var(--primary)]'
                    : 'bg-[var(--surface)] text-[var(--mute)]'
                }`}
              >
                {item.count}
              </span>
            )}
            {item.badge}
          </button>
        );
      })}
    </div>
  );
}
