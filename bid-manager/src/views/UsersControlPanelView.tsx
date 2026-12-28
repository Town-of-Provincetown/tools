import { useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import { participationLabel } from '../utils/format';
import { routeHash } from '../utils/links';
import { Button } from '../components/ui/Button';
import { Choices, type Choice } from '../components/ui/Choices';
import { EmptyState } from '../components/ui/EmptyState';
import { VerifiedPill } from '../components/ui/Pill';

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
        description="Choose Bid Manager (Admin) in the preview controls below to inspect and manage Users, Vendors, and Bid associations."
        action={
          <Button variant="primary" size="sm" onClick={() => navigate({ page: 'bids' })}>
            Back to Bids
          </Button>
        }
      />
    );
  }

  const filters: Array<Choice<UserFilter>> = [
    { id: 'all', label: 'All Users', count: counts.all },
    { id: 'unassigned', label: 'Unassigned', count: counts.unassigned },
    { id: 'verified', label: 'Verified', count: counts.verified },
    { id: 'unverified', label: 'Invited / Unverified', count: counts.unverified }
  ];

  return (
    <div className="wb-stack" data-gap="wide">
      <div className="wb-heading">
        <div>
          <h1>Users Control Panel</h1>
          <p>
            Associate users to vendor organizations and bids, reset verification, or change a user’s email while
            preserving Q&amp;A history.
          </p>
        </div>
        <Button variant="primary" onClick={() => openModal({ type: 'user' })}>
          + Add User
        </Button>
      </div>

      <div className="wb-row wb-between">
        <Choices label="Filter users" items={filters} value={filter} onChange={setFilter} />
        <div className="wb-field">
          <input
            type="search"
            placeholder="Email, name or vendor"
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
        <table className="wb-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Vendor</th>
              <th>Bids</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredUsers.map((user) => {
              const vendorBids = user.vendorId ? getVendorParticipations(user.vendorId) : [];

              return (
                <tr key={user.id}>
                  <th scope="row">
                    <div>
                      <div className="wb-row">
                        {user.email}
                        <VerifiedPill at={user.verifiedAt} />
                      </div>
                      <p className="wb-muted wb-small">{user.name || 'No display name'}</p>
                    </div>
                  </th>
                  <td data-label="Vendor">
                    <div className="wb-field">
                      <select
                        aria-label={`Assign vendor for ${user.email}`}
                        value={user.vendorId ?? ''}
                        onChange={(e) => void assignUserVendor(user.id, e.target.value || null)}
                      >
                        <option value="">Unassigned</option>
                        {sortedVendors.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </td>
                  <td data-label="Bids">
                    {vendorBids.length === 0 ? (
                      <span className="wb-muted">None</span>
                    ) : (
                      <div>
                        {vendorBids.map(({ bid, participation }) => (
                          <p key={bid.id}>
                            <a className="wb-link" href={routeHash({ page: 'bid', bidId: bid.id, tab: 'vendors' })}>
                              {bid.refCode}
                            </a>{' '}
                            <span className="wb-muted wb-small">{participationLabel[participation.status]}</span>
                          </p>
                        ))}
                      </div>
                    )}
                  </td>
                  <td>
                    <div className="wb-row">
                      <Button size="sm" onClick={() => openModal({ type: 'user', userId: user.id })}>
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
      )}
    </div>
  );
}
