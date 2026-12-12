import { useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { Pill } from '../components/ui/Pill';

type UserFilter = 'all' | 'unassigned' | 'verified' | 'unverified';

export function UsersControlPanelView() {
  const {
    snapshot,
    navigate,
    openModal,
    isManager,
    getVendor,
    getVendorParticipations,
    assignUserVendor
  } = useApp();

  const [filter, setFilter] = useState<UserFilter>('all');
  const [query, setQuery] = useState('');

  const sortedVendors = useMemo(() => {
    if (!snapshot) return [];
    return [...snapshot.vendors].sort((a, b) => a.name.localeCompare(b.name));
  }, [snapshot]);

  const sortedUsers = useMemo(() => {
    if (!snapshot) return [];
    return [...snapshot.users].sort((a, b) => a.email.localeCompare(b.email));
  }, [snapshot]);

  const counts = useMemo(() => {
    return {
      all: sortedUsers.length,
      unassigned: sortedUsers.filter((u) => !u.vendorId).length,
      verified: sortedUsers.filter((u) => !!u.verifiedAt).length,
      unverified: sortedUsers.filter((u) => !u.verifiedAt).length
    };
  }, [sortedUsers]);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortedUsers.filter((user) => {
      if (filter === 'unassigned' && user.vendorId) return false;
      if (filter === 'verified' && !user.verifiedAt) return false;
      if (filter === 'unverified' && user.verifiedAt) return false;
      if (!q) return true;
      const vendorName = getVendor(user.vendorId)?.name.toLowerCase() ?? '';
      return (
        user.email.toLowerCase().includes(q) ||
        user.name.toLowerCase().includes(q) ||
        vendorName.includes(q)
      );
    });
  }, [sortedUsers, filter, query, getVendor]);

  if (!snapshot) return null;

  if (!isManager) {
    return (
      <EmptyState
        title="Admin access required"
        description="Switch to Bid Manager in preview controls to inspect and manage Users, Vendors, and Bid associations."
        action={
          <Button variant="primary" size="sm" onClick={() => navigate({ page: 'bids' })}>
            Back to Bids
          </Button>
        }
      />
    );
  }

  const filterButtons: Array<{ id: UserFilter; label: string; count: number }> = [
    { id: 'all', label: 'All Users', count: counts.all },
    { id: 'unassigned', label: 'Unassigned', count: counts.unassigned },
    { id: 'verified', label: 'Verified', count: counts.verified },
    { id: 'unverified', label: 'Invited / Unverified', count: counts.unverified }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">Users Control Panel</h1>
          <p className="mt-1 text-sm text-[var(--mute)]">
            Associate users to vendor organizations and bids, reset verification, or change a user’s email while
            preserving Q&amp;A history.
          </p>
        </div>

        <Button variant="primary" onClick={() => openModal({ type: 'user' })}>
          + Add User
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter users">
          {filterButtons.map((btn) => {
            const active = filter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilter(btn.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-ink)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--mute)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]'
                }`}
              >
                <span>{btn.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.25 text-[11px] font-semibold ${
                    active ? 'bg-white/20 text-white' : 'bg-[var(--surface-subtle)] text-[var(--mute)]'
                  }`}
                >
                  {btn.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="w-full sm:w-72">
          <input
            type="search"
            className="bm-input"
            placeholder="Search by email, name, or vendor..."
            aria-label="Search users"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {filteredUsers.length === 0 ? (
        <EmptyState
          title="No matching users"
          description="Try resetting your filter or add a new user record."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setFilter('all');
                setQuery('');
              }}
            >
              Reset filters
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--mute)]">
                <th className="px-4 py-3">User Email &amp; Name</th>
                <th className="px-4 py-3">Associated Vendor</th>
                <th className="px-4 py-3">Associated Bids</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {filteredUsers.map((user) => {
                const vendorBids = user.vendorId ? getVendorParticipations(user.vendorId) : [];

                return (
                  <tr key={user.id} className="align-top">
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-[var(--ink)]">{user.email}</span>
                        <Pill tone={user.verifiedAt ? 'open' : 'pending'}>
                          {user.verifiedAt ? 'Verified' : 'Invited / Unverified'}
                        </Pill>
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--mute)]">{user.name || 'No display name'}</p>
                    </td>

                    <td className="px-4 py-3">
                      <select
                        aria-label={`Assign vendor for ${user.email}`}
                        className="bm-select max-w-[230px] text-xs"
                        value={user.vendorId ?? ''}
                        onChange={(e) => void assignUserVendor(user.id, e.target.value || null)}
                      >
                        <option value="">— Unassigned —</option>
                        {sortedVendors.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="px-4 py-3">
                      {vendorBids.length === 0 ? (
                        <span className="text-xs text-[var(--mute)]">None</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {vendorBids.map(({ bid, participation }) => (
                            <button
                              key={bid.id}
                              type="button"
                              onClick={() => navigate({ page: 'bid', bidId: bid.id, tab: 'vendors' })}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--primary)] hover:text-[var(--primary)]"
                            >
                              <span className="font-mono">{bid.refCode}</span>
                              <span className="text-[var(--mute)]">· {participation.status}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openModal({ type: 'user', userId: user.id })}
                        >
                          Edit / Change Email
                        </Button>
                        {user.vendorId && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openModal({ type: 'vendor-bid', vendorId: user.vendorId as string })}
                          >
                            Assign Bid
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
