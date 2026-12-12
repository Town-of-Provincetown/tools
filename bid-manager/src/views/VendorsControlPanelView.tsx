import { useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import type { ParticipationStatus } from '../types/domain';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { Pill } from '../components/ui/Pill';

export function VendorsControlPanelView() {
  const {
    snapshot,
    navigate,
    openModal,
    isManager,
    getVendorUsers,
    getVendorParticipations,
    assignUserVendor,
    updateParticipationStatus
  } = useApp();

  const [query, setQuery] = useState('');

  const filteredVendors = useMemo(() => {
    if (!snapshot) return [];
    const q = query.trim().toLowerCase();
    const sorted = [...snapshot.vendors].sort((a, b) => a.name.localeCompare(b.name));
    if (!q) return sorted;
    return sorted.filter((v) => {
      const users = getVendorUsers(v.id);
      return (
        v.name.toLowerCase().includes(q) ||
        v.notes.toLowerCase().includes(q) ||
        users.some((u) => u.email.toLowerCase().includes(q) || u.name.toLowerCase().includes(q))
      );
    });
  }, [snapshot, query, getVendorUsers]);

  if (!snapshot) return null;

  if (!isManager) {
    return (
      <EmptyState
        title="Admin access required"
        description="Switch to Bid Manager in preview controls to manage vendor organizations."
        action={
          <Button variant="primary" size="sm" onClick={() => navigate({ page: 'bids' })}>
            Back to Bids
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">Vendors Directory</h1>
          <p className="mt-1 text-sm text-[var(--mute)]">
            Organize vendor accounts, multiple associated user emails per vendor, and active bid participation.
          </p>
        </div>

        <Button variant="primary" onClick={() => openModal({ type: 'vendor' })}>
          + New Vendor
        </Button>
      </div>

      <div className="flex justify-end">
        <div className="w-full sm:w-80">
          <input
            type="search"
            className="bm-input"
            placeholder="Search vendor name, notes, or email..."
            aria-label="Search vendors"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {filteredVendors.length === 0 ? (
        <EmptyState
          title="No matching vendors"
          description="Clear the search input or create a new vendor organization."
          action={
            query ? (
              <Button variant="secondary" size="sm" onClick={() => setQuery('')}>
                Clear search
              </Button>
            ) : (
              <Button variant="primary" size="sm" onClick={() => openModal({ type: 'vendor' })}>
                + New Vendor
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          {filteredVendors.map((vendor) => {
            const users = getVendorUsers(vendor.id);
            const participations = getVendorParticipations(vendor.id);

            return (
              <section
                key={vendor.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-[var(--ink)]">{vendor.name}</h2>
                      <Pill tone="info">
                        {users.length} {users.length === 1 ? 'email' : 'emails'}
                      </Pill>
                      <Pill tone="open">
                        {participations.length} {participations.length === 1 ? 'bid' : 'bids'}
                      </Pill>
                    </div>
                    {vendor.notes && <p className="mt-1 text-xs text-[var(--mute)]">{vendor.notes}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openModal({ type: 'vendor', vendorId: vendor.id })}
                    >
                      Edit Vendor
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openModal({ type: 'user', presetVendorId: vendor.id })}
                    >
                      + Add User Email
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => openModal({ type: 'vendor-bid', vendorId: vendor.id })}
                    >
                      + Associate to Bid
                    </Button>
                  </div>
                </div>

                <div className="mt-4 grid gap-5 md:grid-cols-2">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--mute)]">
                      Associated User Emails
                    </h3>
                    {users.length === 0 ? (
                      <p className="mt-2 text-xs text-[var(--mute)]">No user emails associated yet.</p>
                    ) : (
                      <ul className="mt-2 space-y-2">
                        {users.map((u) => (
                          <li
                            key={u.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-xs font-medium text-[var(--ink)]">{u.email}</span>
                                <Pill tone={u.verifiedAt ? 'open' : 'pending'}>
                                  {u.verifiedAt ? 'Verified' : 'Invited'}
                                </Pill>
                              </div>
                              {u.name && <p className="text-[11px] text-[var(--mute)]">{u.name}</p>}
                            </div>
                            <div className="flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openModal({ type: 'user', userId: u.id })}
                              >
                                Edit Email
                              </Button>
                              <Button
                                variant="danger-ghost"
                                size="sm"
                                onClick={() => void assignUserVendor(u.id, null)}
                              >
                                Unlink
                              </Button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--mute)]">
                      Associated Bids
                    </h3>
                    {participations.length === 0 ? (
                      <p className="mt-2 text-xs text-[var(--mute)]">Not associated with any bids yet.</p>
                    ) : (
                      <ul className="mt-2 space-y-2">
                        {participations.map(({ bid, participation }) => (
                          <li
                            key={bid.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="font-mono text-[11px] font-semibold text-[var(--mute)]">{bid.refCode}</p>
                              <p className="truncate text-xs font-medium text-[var(--ink)]">{bid.title}</p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <select
                                aria-label={`Bid ${bid.refCode} status for ${vendor.name}`}
                                className="bm-select w-32 py-1 text-xs"
                                value={participation.status}
                                onChange={(e) =>
                                  void updateParticipationStatus(
                                    bid.id,
                                    vendor.id,
                                    e.target.value as ParticipationStatus
                                  )
                                }
                              >
                                <option value="interested">Participating</option>
                                <option value="invited">Invited</option>
                                <option value="withdrawn">Withdrawn</option>
                              </select>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => navigate({ page: 'bid', bidId: bid.id, tab: 'vendors' })}
                              >
                                Open
                              </Button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
