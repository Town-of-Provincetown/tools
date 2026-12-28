import { useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import { routeHash } from '../utils/links';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ParticipationSelect } from '../components/ui/ParticipationSelect';
import { VerifiedPill } from '../components/ui/Pill';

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
        description="Choose Bid Manager (Admin) in the preview controls below to manage vendor organizations."
        action={
          <Button variant="primary" size="sm" onClick={() => navigate({ page: 'bids' })}>
            Back to Bids
          </Button>
        }
      />
    );
  }

  return (
    <div className="wb-stack" data-gap="wide">
      <div className="wb-heading">
        <div>
          <h1>Vendors Directory</h1>
          <p>
            Organize vendor accounts, multiple associated user emails per vendor, and active bid participation.
          </p>
        </div>
        <div className="wb-toolbar">
          <div className="wb-field">
            <input
              type="search"
              placeholder="Name, notes or email"
              aria-label="Search vendors"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <Button variant="primary" onClick={() => openModal({ type: 'vendor' })}>
            + New Vendor
          </Button>
        </div>
      </div>

      {filteredVendors.length === 0 ? (
        <EmptyState
          title="No matching vendors"
          description="Clear the search input or create a new vendor organization."
          action={
            query ? (
              <Button onClick={() => setQuery('')}>Clear search</Button>
            ) : (
              <Button onClick={() => openModal({ type: 'vendor' })}>+ New Vendor</Button>
            )
          }
        />
      ) : (
        filteredVendors.map((vendor) => {
          const users = getVendorUsers(vendor.id);
          const participations = getVendorParticipations(vendor.id);

          return (
            <section key={vendor.id} className="wb-card wb-stack">
              <div className="wb-heading">
                <div>
                  <h2>{vendor.name}</h2>
                  {vendor.notes && <p>{vendor.notes}</p>}
                </div>
                <div className="wb-row">
                  <Button size="sm" onClick={() => openModal({ type: 'vendor', vendorId: vendor.id })}>
                    Edit Vendor
                  </Button>
                  <Button size="sm" onClick={() => openModal({ type: 'user', presetVendorId: vendor.id })}>
                    + Add User Email
                  </Button>
                  <Button size="sm" onClick={() => openModal({ type: 'vendor-bid', vendorId: vendor.id })}>
                    + Associate to Bid
                  </Button>
                </div>
              </div>

              <div className="wb-equal">
                <div>
                  <h3>User Emails ({users.length})</h3>
                  {users.length === 0 ? (
                    <p className="wb-muted">No user emails associated yet.</p>
                  ) : (
                    <div className="wb-rows">
                      {users.map((u) => (
                        <div key={u.id} className="wb-row wb-between">
                          <div>
                            <div className="wb-row">
                              <strong>{u.email}</strong>
                              <VerifiedPill at={u.verifiedAt} />
                            </div>
                            {u.name && <p className="wb-muted wb-small">{u.name}</p>}
                          </div>
                          <div className="wb-row">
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
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3>Bids ({participations.length})</h3>
                  {participations.length === 0 ? (
                    <p className="wb-muted">Not associated with any bids yet.</p>
                  ) : (
                    <div className="wb-rows">
                      {participations.map(({ bid, participation }) => (
                        <div key={bid.id} className="wb-row wb-between">
                          <div>
                            <a className="wb-link" href={routeHash({ page: 'bid', bidId: bid.id, tab: 'vendors' })}>
                              {bid.title}
                            </a>
                            <p className="wb-muted wb-small">{bid.refCode}</p>
                          </div>
                          <ParticipationSelect
                            label={`Bid ${bid.refCode} status for ${vendor.name}`}
                            value={participation.status}
                            onChange={(status) => void updateParticipationStatus(bid.id, vendor.id, status)}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
