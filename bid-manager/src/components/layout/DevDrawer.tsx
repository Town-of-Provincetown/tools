import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../state/AppContext';
import { Button } from '../ui/Button';
import { MailIcon, SlidersIcon } from '../ui/Icons';

export function DevDrawer() {
  const { snapshot, getVendor, devSwitchPersona, openInbox, resetDemoData } = useApp();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const sortedUsers = useMemo(() => {
    if (!snapshot) return [];
    return [...snapshot.users].sort((a, b) => a.email.localeCompare(b.email));
  }, [snapshot]);

  if (!snapshot) return null;

  const unreadCount = snapshot.inbox.filter((m) => !m.read).length;
  const selectValue =
    snapshot.session.persona === 'manager'
      ? 'manager'
      : snapshot.session.activeUserId
        ? `user:${snapshot.session.activeUserId}`
        : 'vendor:guest';

  const handlePersonaChange = async (value: string) => {
    if (value === 'manager') {
      await devSwitchPersona('manager', null);
    } else if (value === 'vendor:guest') {
      await devSwitchPersona('vendor', null);
    } else if (value.startsWith('user:')) {
      await devSwitchPersona('vendor', value.slice(5));
    }
  };

  return (
    <div ref={containerRef} className="fixed bottom-4 left-4 z-40">
      <div
        className={`t-panel-slide absolute bottom-12 left-0 w-[300px] rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-4 shadow-xl ${
          open ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        data-open={open ? 'true' : 'false'}
        aria-hidden={!open}
      >
        <div className="mb-3 flex items-center justify-between border-b border-[var(--border)] pb-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--mute)]">
              Preview Controls
            </p>
            <p className="text-[11px] text-[var(--mute)]">Mock API persona &amp; inbox switcher</p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded px-1.5 py-0.5 text-xs text-[var(--mute)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
          >
            Hide
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label htmlFor="dev-view-as" className="mb-1 block text-xs font-medium text-[var(--ink)]">
              View as
            </label>
            <select
              id="dev-view-as"
              className="bm-select text-xs"
              value={selectValue}
              onChange={(e) => void handlePersonaChange(e.target.value)}
            >
              <option value="manager">Bid Manager (Admin)</option>
              <option value="vendor:guest">Vendor: Unverified / New Visitor</option>
              {sortedUsers.map((user) => {
                const vendor = getVendor(user.vendorId);
                return (
                  <option key={user.id} value={`user:${user.id}`}>
                    Vendor: {user.email} ({vendor ? vendor.name : 'Unassigned'})
                  </option>
                );
              })}
            </select>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <Button
              variant="secondary"
              size="sm"
              className="w-full justify-between"
              onClick={() => {
                setOpen(false);
                void openInbox();
              }}
            >
              <span className="inline-flex items-center gap-1.5">
                <MailIcon className="h-3.5 w-3.5" />
                <span>Simulated Inbox</span>
              </span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[var(--primary)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--primary-ink)]">
                  {unreadCount}
                </span>
              )}
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start text-xs text-[var(--mute)]"
              onClick={() => {
                setOpen(false);
                void resetDemoData();
              }}
            >
              Reset Demo Data
            </Button>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Developer tools"
        className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] shadow-md transition-colors hover:bg-[var(--surface-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
      >
        <SlidersIcon className="h-3.5 w-3.5 text-[var(--mute)]" />
        <span>Dev</span>
        {unreadCount > 0 && (
          <span className="rounded-full bg-[var(--primary)] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[var(--primary-ink)]">
            {unreadCount}
          </span>
        )}
      </button>
    </div>
  );
}
