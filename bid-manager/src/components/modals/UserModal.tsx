import { useMemo, useState } from 'react';
import { useApp } from '../../state/AppContext';
import type { ParticipationStatus } from '../../types/domain';
import { validateEmail } from '../../utils/format';
import { Button } from '../ui/Button';
import { ErrorShake } from '../ui/ErrorShake';
import { Modal } from '../ui/Modal';

export function UserModal({
  open,
  userId,
  presetVendorId,
  onClose
}: {
  open: boolean;
  userId?: string;
  presetVendorId?: string;
  onClose: () => void;
}) {
  const { snapshot, saveUser } = useApp();

  const existing = useMemo(
    () => (userId && snapshot ? snapshot.users.find((u) => u.id === userId) ?? null : null),
    [snapshot, userId]
  );

  const sortedVendors = useMemo(
    () => (snapshot ? [...snapshot.vendors].sort((a, b) => a.name.localeCompare(b.name)) : []),
    [snapshot]
  );

  const [email, setEmail] = useState(existing?.email ?? '');
  const [name, setName] = useState(existing?.name ?? '');
  const [vendorSelect, setVendorSelect] = useState<string>(existing?.vendorId ?? presetVendorId ?? '');
  const [newVendorName, setNewVendorName] = useState('');
  const [bidId, setBidId] = useState('');
  const [bidStatus, setBidStatus] = useState<ParticipationStatus>('invited');
  const [resetVerification, setResetVerification] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  if (!snapshot) return null;

  const isCreatingNewVendor = vendorSelect === '__new__';
  const hasVendorAssignment = isCreatingNewVendor ? !!newVendorName.trim() : !!vendorSelect;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailChk = validateEmail(email);
    if (!emailChk.ok) {
      setError(emailChk.error);
      setShakeKey((k) => k + 1);
      return;
    }

    if (isCreatingNewVendor && !newVendorName.trim()) {
      setError('Enter a name for the new vendor organization.');
      setShakeKey((k) => k + 1);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await saveUser({
        id: existing?.id,
        email: emailChk.email,
        name: name.trim(),
        vendorId: isCreatingNewVendor ? null : vendorSelect || null,
        newVendorName: isCreatingNewVendor ? newVendorName.trim() : undefined,
        bidId: !existing && hasVendorAssignment && bidId ? bidId : undefined,
        bidStatus: !existing && hasVendorAssignment && bidId ? bidStatus : undefined,
        resetVerification: existing ? resetVerification : undefined
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save user record.');
      setShakeKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={existing ? 'Edit / Reset User Email' : 'Add User to Control Panel'}
      subtitle={
        existing
          ? 'Changing a user’s email preserves their stable User ID and existing Q&A attribution.'
          : 'Create a user record and optionally link them to a vendor and solicitation.'
      }
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="user-form" variant="primary" disabled={submitting}>
            {submitting ? 'Saving...' : existing ? 'Save User Changes' : 'Create User'}
          </Button>
        </>
      }
    >
      <form id="user-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label htmlFor="user-email" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
            Email Address
          </label>
          <ErrorShake error={error} shakeKey={shakeKey}>
            <input
              id="user-email"
              type="email"
              className="bm-input t-input"
              placeholder="name@vendor.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
            />
          </ErrorShake>
        </div>

        <div>
          <label htmlFor="user-name" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
            Display Name <span className="font-normal text-[var(--mute)]">(optional)</span>
          </label>
          <input
            id="user-name"
            type="text"
            className="bm-input"
            placeholder="Jordan Lee"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="user-vendor" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
            Associated Vendor
          </label>
          <select
            id="user-vendor"
            className="bm-select"
            value={vendorSelect}
            onChange={(e) => setVendorSelect(e.target.value)}
          >
            <option value="">— Unassigned —</option>
            {sortedVendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
            <option value="__new__">+ Create new vendor...</option>
          </select>
        </div>

        {isCreatingNewVendor && (
          <div>
            <label htmlFor="user-new-vendor" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
              New Vendor Name
            </label>
            <input
              id="user-new-vendor"
              type="text"
              className="bm-input"
              placeholder="Truro Harbor Builders"
              value={newVendorName}
              onChange={(e) => setNewVendorName(e.target.value)}
            />
          </div>
        )}

        {!existing && hasVendorAssignment && (
          <div className="grid gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="user-bid" className="mb-1 block text-xs font-medium text-[var(--ink)]">
                Associate Vendor to Bid (optional)
              </label>
              <select
                id="user-bid"
                className="bm-select text-xs"
                value={bidId}
                onChange={(e) => setBidId(e.target.value)}
              >
                <option value="">— None —</option>
                {snapshot.bids.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.refCode} · {b.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="user-bid-status" className="mb-1 block text-xs font-medium text-[var(--ink)]">
                Participation Status
              </label>
              <select
                id="user-bid-status"
                className="bm-select text-xs"
                value={bidStatus}
                disabled={!bidId}
                onChange={(e) => setBidStatus(e.target.value as ParticipationStatus)}
              >
                <option value="invited">Invited</option>
                <option value="interested">Participating</option>
              </select>
            </div>
          </div>
        )}

        {existing && (
          <label className="inline-flex items-center gap-2 text-sm text-[var(--ink)]">
            <input
              type="checkbox"
              checked={resetVerification}
              onChange={(e) => setResetVerification(e.target.checked)}
            />
            <span>Reset email verification (require fresh 6-digit login code)</span>
          </label>
        )}
      </form>
    </Modal>
  );
}
