import { useMemo, useState } from 'react';
import { useApp } from '../../state/AppContext';
import { validateEmail } from '../../utils/format';
import { Button } from '../ui/Button';
import { ErrorShake } from '../ui/ErrorShake';
import { Modal } from '../ui/Modal';

export function InviteVendorModal({
  open,
  bidId,
  onClose
}: {
  open: boolean;
  bidId: string;
  onClose: () => void;
}) {
  const { snapshot, getVendorUsers, inviteVendorToBid } = useApp();

  const [vendorMode, setVendorMode] = useState<'existing' | 'new'>('existing');
  const [selectedVendorId, setSelectedVendorId] = useState(() => snapshot?.vendors[0]?.id ?? '');
  const [newVendorName, setNewVendorName] = useState('');
  const [emailsText, setEmailsText] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const bid = useMemo(() => snapshot?.bids.find((b) => b.id === bidId) ?? null, [snapshot, bidId]);
  const sortedVendors = useMemo(
    () => (snapshot ? [...snapshot.vendors].sort((a, b) => a.name.localeCompare(b.name)) : []),
    [snapshot]
  );

  if (!bid) return null;

  const existingVendorEmails =
    vendorMode === 'existing' && selectedVendorId ? getVendorUsers(selectedVendorId).map((u) => u.email) : [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (vendorMode === 'new' && !newVendorName.trim()) {
      setError('Enter a name for the new vendor organization.');
      setShakeKey((k) => k + 1);
      return;
    }
    if (vendorMode === 'existing' && !selectedVendorId) {
      setError('Select an existing vendor or switch to create a new vendor.');
      setShakeKey((k) => k + 1);
      return;
    }

    const parsedEmails = emailsText
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const em of parsedEmails) {
      const check = validateEmail(em);
      if (!check.ok) {
        setError(check.error);
        setShakeKey((k) => k + 1);
        return;
      }
    }

    if (vendorMode === 'new' && parsedEmails.length === 0) {
      setError('Enter at least one team email address to invite for the new vendor.');
      setShakeKey((k) => k + 1);
      return;
    }

    if (vendorMode === 'existing' && parsedEmails.length === 0 && existingVendorEmails.length === 0) {
      setError('This vendor has no associated emails yet. Enter at least one email address above.');
      setShakeKey((k) => k + 1);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await inviteVendorToBid(bid.id, {
        vendorId: vendorMode === 'existing' ? selectedVendorId : undefined,
        newVendorName: vendorMode === 'new' ? newVendorName.trim() : undefined,
        emails: parsedEmails,
        note: note.trim() || undefined
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send vendor invitation.');
      setShakeKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Invite Vendor · ${bid.refCode}`}
      subtitle="Select an existing vendor or register a new organization and team emails."
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="invite-vendor-form" variant="primary" disabled={submitting}>
            {submitting ? 'Inviting...' : 'Send Invitation'}
          </Button>
        </>
      }
    >
      <form id="invite-vendor-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="flex gap-2">
          <Button
            type="button"
            variant={vendorMode === 'existing' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setVendorMode('existing')}
          >
            Existing Vendor
          </Button>
          <Button
            type="button"
            variant={vendorMode === 'new' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setVendorMode('new')}
          >
            New Vendor Organization
          </Button>
        </div>

        {vendorMode === 'existing' ? (
          <div>
            <label htmlFor="invite-vendor-select" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
              Vendor Organization
            </label>
            <select
              id="invite-vendor-select"
              className="bm-select"
              value={selectedVendorId}
              onChange={(e) => setSelectedVendorId(e.target.value)}
            >
              {sortedVendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({getVendorUsers(v.id).length} emails)
                </option>
              ))}
            </select>
            {existingVendorEmails.length > 0 && (
              <p className="mt-1.5 text-xs text-[var(--mute)]">
                Existing emails: {existingVendorEmails.join(', ')}
              </p>
            )}
          </div>
        ) : (
          <div>
            <label htmlFor="invite-new-vendor" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
              New Vendor Name
            </label>
            <input
              id="invite-new-vendor"
              type="text"
              className="bm-input"
              placeholder="Provincetown Marine Supply Co."
              value={newVendorName}
              onChange={(e) => setNewVendorName(e.target.value)}
            />
          </div>
        )}

        <div>
          <label htmlFor="invite-emails" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
            {vendorMode === 'existing' ? 'Additional Team Emails (comma or newline separated)' : 'Team Emails'}
          </label>
          <ErrorShake error={error} shakeKey={shakeKey}>
            <textarea
              id="invite-emails"
              rows={3}
              className="bm-textarea t-input"
              placeholder={'bids@vendor.com\nestimating@vendor.com'}
              value={emailsText}
              onChange={(e) => {
                setEmailsText(e.target.value);
                if (error) setError(null);
              }}
            />
          </ErrorShake>
        </div>

        <div>
          <label htmlFor="invite-note" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
            Invitation Note <span className="font-normal text-[var(--mute)]">(optional)</span>
          </label>
          <input
            id="invite-note"
            type="text"
            className="bm-input"
            placeholder="Invited for phase 1 harbor pile inspection."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}
