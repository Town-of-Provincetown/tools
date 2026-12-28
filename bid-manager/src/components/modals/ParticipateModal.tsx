import { useMemo, useState } from 'react';
import { useApp } from '../../state/AppContext';
import { Button } from '../ui/Button';
import { FieldError } from '../ui/FieldError';
import { Modal } from '../ui/Modal';

export function ParticipateModal({
  open,
  bidId,
  onClose
}: {
  open: boolean;
  bidId: string;
  onClose: () => void;
}) {
  const { snapshot, currentUser, currentVendor, getVendorUsers, confirmParticipation } = useApp();
  const [vendorName, setVendorName] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const bid = useMemo(() => snapshot?.bids.find((b) => b.id === bidId) ?? null, [snapshot, bidId]);
  const teamCount = currentVendor ? getVendorUsers(currentVendor.id).length : 1;

  if (!bid) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentVendor && !vendorName.trim()) {
      setError('Enter your vendor or company name to participate.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await confirmParticipation(bid.id, {
        vendorName: currentVendor ? undefined : vendorName.trim(),
        note: note.trim() || undefined
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to confirm participation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Participate in ${bid.refCode}`}
      subtitle={bid.title}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="participate-form" variant="primary" disabled={submitting}>
            {submitting ? 'Confirming...' : 'Confirm Participation'}
          </Button>
        </>
      }
    >
      <form id="participate-form" onSubmit={(e) => void handleSubmit(e)} className="wb-stack">
        {currentVendor ? (
          <div className="wb-card">
            <p className="wb-muted wb-small">Participating Organization</p>
            <strong>{currentVendor.name}</strong>
            <p className="wb-muted wb-small">
              Signed in as {currentUser?.email}. All {teamCount} team{' '}
              {teamCount === 1 ? 'email receives' : 'emails receive'} Q&amp;A notifications and addenda.
            </p>
          </div>
        ) : (
          <div className="wb-field">
            <label htmlFor="part-vendor-name">
              Vendor / Organization Name
            </label>
            <FieldError error={error}>
              <input
                id="part-vendor-name"
                type="text"
                placeholder="Outer Cape Contracting LLC"
                value={vendorName}
                onChange={(e) => {
                  setVendorName(e.target.value);
                  if (error) setError(null);
                }}
              />
            </FieldError>
          </div>
        )}

        <div className="wb-field">
          <label htmlFor="part-note">
            Participation Note <small>(optional)</small>
          </label>
          <textarea
            id="part-note"
            rows={3}
            placeholder="Primary estimator contact, relevant license numbers, or questions..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}
