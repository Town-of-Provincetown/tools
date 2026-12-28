import { useMemo, useState } from 'react';
import { useApp } from '../../state/AppContext';
import { validateEmail } from '../../utils/format';
import { Button } from '../ui/Button';
import { Choices } from '../ui/Choices';
import { FieldError } from '../ui/FieldError';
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
      return;
    }
    if (vendorMode === 'existing' && !selectedVendorId) {
      setError('Select an existing vendor or switch to create a new vendor.');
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
        return;
      }
    }

    if (vendorMode === 'new' && parsedEmails.length === 0) {
      setError('Enter at least one team email address to invite for the new vendor.');
      return;
    }

    if (vendorMode === 'existing' && parsedEmails.length === 0 && existingVendorEmails.length === 0) {
      setError('This vendor has no associated emails yet. Enter at least one email address above.');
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
      <form id="invite-vendor-form" onSubmit={(e) => void handleSubmit(e)} className="wb-stack">
        <Choices
          label="Vendor to invite"
          value={vendorMode}
          onChange={setVendorMode}
          items={[
            { id: 'existing', label: 'Existing Vendor' },
            { id: 'new', label: 'New Vendor Organization' }
          ]}
        />

        {vendorMode === 'existing' ? (
          <div className="wb-field">
            <label htmlFor="invite-vendor-select">
              Vendor Organization
            </label>
            <select
              id="invite-vendor-select"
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
              <small>
                Existing emails: {existingVendorEmails.join(', ')}
              </small>
            )}
          </div>
        ) : (
          <div className="wb-field">
            <label htmlFor="invite-new-vendor">
              New Vendor Name
            </label>
            <input
              id="invite-new-vendor"
              type="text"
              placeholder="Provincetown Marine Supply Co."
              value={newVendorName}
              onChange={(e) => setNewVendorName(e.target.value)}
            />
          </div>
        )}

        <div className="wb-field">
          <label htmlFor="invite-emails">
            {vendorMode === 'existing' ? 'Additional Team Emails (comma or newline separated)' : 'Team Emails'}
          </label>
          <FieldError error={error}>
            <textarea
              id="invite-emails"
              rows={3}
              placeholder={'bids@vendor.com\nestimating@vendor.com'}
              value={emailsText}
              onChange={(e) => {
                setEmailsText(e.target.value);
                if (error) setError(null);
              }}
            />
          </FieldError>
        </div>

        <div className="wb-field">
          <label htmlFor="invite-note">
            Invitation Note <small>(optional)</small>
          </label>
          <input
            id="invite-note"
            type="text"
            placeholder="Invited for phase 1 harbor pile inspection."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}
