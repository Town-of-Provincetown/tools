import { useMemo, useState } from 'react';
import { useApp } from '../../state/AppContext';
import type { ParticipationStatus } from '../../types/domain';
import { Button } from '../ui/Button';
import { FieldError } from '../ui/FieldError';
import { Modal } from '../ui/Modal';

export function VendorBidModal({
  open,
  vendorId,
  onClose
}: {
  open: boolean;
  vendorId: string;
  onClose: () => void;
}) {
  const { snapshot, getVendor, associateVendorToBid } = useApp();

  const vendor = getVendor(vendorId);
  const bids = useMemo(() => snapshot?.bids ?? [], [snapshot]);

  const [bidId, setBidId] = useState(() => bids[0]?.id ?? '');
  const [status, setStatus] = useState<ParticipationStatus>('invited');
  const [note, setNote] = useState('');
  const [sendInviteEmail, setSendInviteEmail] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!vendor) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bidId) {
      setError('Select a solicitation.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await associateVendorToBid(vendor.id, {
        bidId,
        status,
        note: note.trim() || undefined,
        sendInviteEmail
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update Vendor ↔ Bid link.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Associate ${vendor.name} to Bid`}
      subtitle="Link this vendor organization and all of its associated user emails to a solicitation."
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="vendor-bid-form" variant="primary" disabled={submitting}>
            {submitting ? 'Saving...' : 'Save Association'}
          </Button>
        </>
      }
    >
      <form id="vendor-bid-form" onSubmit={(e) => void handleSubmit(e)} className="wb-stack">
        <div className="wb-field">
          <label htmlFor="vb-bid">
            Solicitation
          </label>
          <FieldError error={error}>
            <select
              id="vb-bid"
              value={bidId}
              onChange={(e) => {
                setBidId(e.target.value);
                if (error) setError(null);
              }}
            >
              {bids.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.refCode} · {b.title}
                </option>
              ))}
            </select>
          </FieldError>
        </div>

        <div className="wb-field">
          <label htmlFor="vb-status">
            Participation Status
          </label>
          <select
            id="vb-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as ParticipationStatus)}
          >
            <option value="invited">Invited</option>
            <option value="interested">Participating</option>
            <option value="withdrawn">Withdrawn</option>
          </select>
        </div>

        <div className="wb-field">
          <label htmlFor="vb-note">
            Note <small>(optional)</small>
          </label>
          <input
            id="vb-note"
            type="text"
            placeholder="Assigned from Users Control Panel"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <label className="wb-check">
          <input
            type="checkbox"
            checked={sendInviteEmail}
            onChange={(e) => setSendInviteEmail(e.target.checked)}
          />
          <span>Send notification email to vendor’s associated user emails</span>
        </label>
      </form>
    </Modal>
  );
}
