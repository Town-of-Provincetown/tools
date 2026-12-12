import { MANAGER_EMAIL } from '../../api/mockData';
import { useApp } from '../../state/AppContext';
import { Button } from '../ui/Button';
import { Pill } from '../ui/Pill';
import { SlidingTabs } from '../ui/SlidingTabs';

type ManagerNavId = 'bids' | 'vendors' | 'users';
type VendorNavId = 'bids' | 'team';

export function AppHeader() {
  const { snapshot, route, navigate, isManager, currentUser, currentVendor, getVendorUsers, signOut } = useApp();

  if (!snapshot) return null;

  const unassignedCount = snapshot.users.filter((u) => !u.vendorId).length;
  const openAndClosedBidsCount = snapshot.bids.filter((b) => b.status !== 'draft').length;
  const teamUsersCount = currentVendor ? getVendorUsers(currentVendor.id).length : 0;

  const managerActiveTab: ManagerNavId =
    route.page === 'vendors' ? 'vendors' : route.page === 'users' ? 'users' : 'bids';
  const vendorActiveTab: VendorNavId = route.page === 'team' ? 'team' : 'bids';

  return (
    <header className="border-b border-[var(--border)] bg-[var(--surface)]">
      <div className="mx-auto max-w-[1120px] px-4 sm:px-6">
        <div className="flex min-h-[64px] flex-wrap items-center justify-between gap-3 py-3">
          <button
            type="button"
            onClick={() => navigate({ page: 'bids' })}
            className="flex items-center gap-3 text-left transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--primary)] text-sm font-bold tracking-tight text-[var(--primary-ink)]">
              PT
            </span>
            <span>
              <span className="block text-[15px] font-semibold tracking-tight text-[var(--ink)]">
                Bid Manager
              </span>
              <span className="block text-xs text-[var(--mute)]">
                Town of Provincetown · Solicitations, Q&amp;A &amp; Addenda
              </span>
            </span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            {isManager ? (
              <>
                <Pill tone="open">Bid Manager (Admin)</Pill>
                <span className="text-xs font-medium text-[var(--mute)]">{MANAGER_EMAIL}</span>
              </>
            ) : currentUser ? (
              <>
                {currentVendor ? (
                  <Pill tone="info">{currentVendor.name}</Pill>
                ) : (
                  <Pill tone="pending">Unassigned Vendor</Pill>
                )}
                <span className="text-xs font-medium text-[var(--ink)]">{currentUser.email}</span>
                <Button variant="ghost" size="sm" onClick={() => void signOut()}>
                  Sign Out
                </Button>
              </>
            ) : null}
          </div>
        </div>

        {(isManager || currentUser) && (
          <nav className="border-t border-[var(--border)] py-2.5" aria-label="Primary workspace navigation">
            {isManager ? (
              <SlidingTabs<ManagerNavId>
                ariaLabel="Admin views"
                activeId={managerActiveTab}
                onChange={(id) => navigate({ page: id })}
                items={[
                  { id: 'bids', label: 'Bids', count: snapshot.bids.length },
                  { id: 'vendors', label: 'Vendors', count: snapshot.vendors.length },
                  {
                    id: 'users',
                    label: 'Users Control Panel',
                    count: snapshot.users.length,
                    badge:
                      unassignedCount > 0 ? (
                        <Pill tone="pending">{unassignedCount} unassigned</Pill>
                      ) : undefined
                  }
                ]}
              />
            ) : (
              <SlidingTabs<VendorNavId>
                ariaLabel="Vendor views"
                activeId={vendorActiveTab}
                onChange={(id) => navigate({ page: id })}
                items={[
                  { id: 'bids', label: 'Bids', count: openAndClosedBidsCount },
                  { id: 'team', label: 'My Vendor Team', count: teamUsersCount }
                ]}
              />
            )}
          </nav>
        )}
      </div>
    </header>
  );
}
