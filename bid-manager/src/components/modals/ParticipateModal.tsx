import { useMemo, useState } from 'react';
import { useApp } from '../../state/AppContext';
import { Button } from '../ui/Button';
import { ErrorShake } from '../ui/ErrorShake';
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
  const [shakeKey, setShakeKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const bid = useMemo(() => snapshot?.bids.find((b) => b.id === bidId) ?? null, [snapshot, bidId]);
  const teamCount = currentVendor ? getVendorUsers(currentVendor.id).length : 1;

  if (!bid) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentVendor && !vendorName.trim()) {
      setError('Enter your vendor or company name to participate.');
      setShakeKey((k) => k + 1);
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
      setShakeKey((k) => k + 1);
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
      <form id="participate-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {currentVendor ? (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 text-sm">
            <p className="text-xs font-medium uppercase tracking-wide text-[var(--mute)]">
              Participating Organization
            </p>
            <p className="mt-1 font-semibold text-[var(--ink)]">{currentVendor.name}</p>
            <p className="mt-0.5 text-xs text-[var(--mute)]">
              Signed in as {currentUser?.email}. All {teamCount} team{' '}
              {teamCount === 1 ? 'email receives' : 'emails receive'} Q&amp;A notifications and addenda.
            </p>
          </div>
        ) : (
          <div>
            <label htmlFor="part-vendor-name" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
              Vendor / Organization Name
            </label>
            <ErrorShake error={error} shakeKey={shakeKey}>
              <input
                id="part-vendor-name"
                type="text"
                className="bm-input t-input"
                placeholder="Outer Cape Contracting LLC"
                value={vendorName}
                onChange={(e) => {
                  setVendorName(e.target.value);
                  if (error) setError(null);
                }}
              />
            </ErrorShake>
          </div>
        )}

        <div>
          <label htmlFor="part-note" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
            Participation Note <span className="font-normal text-[var(--mute)]">(optional)</span>
          </label>
          <textarea
            id="part-note"
            rows={3}
            className="bm-textarea"
            placeholder="Primary estimator contact, relevant license numbers, or questions..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}
