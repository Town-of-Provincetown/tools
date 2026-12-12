import { useMemo, useState } from 'react';
import { useApp } from '../../state/AppContext';
import type { ParticipationStatus } from '../../types/domain';
import { Button } from '../ui/Button';
import { ErrorShake } from '../ui/ErrorShake';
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
  const [shakeKey, setShakeKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  if (!vendor) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bidId) {
      setError('Select a solicitation.');
      setShakeKey((k) => k + 1);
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
      setShakeKey((k) => k + 1);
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
      <form id="vendor-bid-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label htmlFor="vb-bid" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
            Solicitation
          </label>
          <ErrorShake error={error} shakeKey={shakeKey}>
            <select
              id="vb-bid"
              className="bm-select t-input"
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
          </ErrorShake>
        </div>

        <div>
          <label htmlFor="vb-status" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
            Participation Status
          </label>
          <select
            id="vb-status"
            className="bm-select"
            value={status}
            onChange={(e) => setStatus(e.target.value as ParticipationStatus)}
          >
            <option value="invited">Invited</option>
            <option value="interested">Participating</option>
            <option value="withdrawn">Withdrawn</option>
          </select>
        </div>

        <div>
          <label htmlFor="vb-note" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
            Note <span className="font-normal text-[var(--mute)]">(optional)</span>
          </label>
          <input
            id="vb-note"
            type="text"
            className="bm-input"
            placeholder="Assigned from Users Control Panel"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <label className="inline-flex items-center gap-2 text-sm text-[var(--ink)]">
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
