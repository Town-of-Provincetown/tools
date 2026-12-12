import { useMemo } from 'react';
import { useApp } from '../../state/AppContext';
import { Button } from '../ui/Button';
import { EmailPackage } from '../ui/EmailPackage';
import { Modal } from '../ui/Modal';

export function ViewAnnouncementModal({
  open,
  bidId,
  annId,
  onClose
}: {
  open: boolean;
  bidId: string;
  annId: string;
  onClose: () => void;
}) {
  const { snapshot, getVendor } = useApp();

  const bid = useMemo(() => snapshot?.bids.find((b) => b.id === bidId) ?? null, [snapshot, bidId]);
  const ann = useMemo(() => bid?.announcements.find((a) => a.id === annId) ?? null, [bid, annId]);

  if (!bid || !ann) return null;

  const vendorNames = ann.vendorIds.map((id) => getVendor(id)?.name ?? id);

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={`${ann.number} · ${bid.refCode}`}
      subtitle={`Sent by ${ann.sentBy} to ${ann.vendorIds.length} vendors (${ann.recipients.length} emails)`}
      footer={
        <Button type="button" variant="primary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--mute)]">
          <strong className="text-[var(--ink)]">Target Vendors:</strong>{' '}
          {vendorNames.length > 0 ? vendorNames.join(', ') : 'None'}
        </div>

        <EmailPackage
          email={{
            kind: 'announcement',
            bidId: bid.id,
            bidRef: bid.refCode,
            bidTitle: bid.title,
            addendumNumber: ann.number,
            vendorCount: ann.vendorIds.length,
            from: `Town of Provincetown Bid Manager <${ann.sentBy}>`,
            to: ann.recipients,
            subject: `[${bid.refCode}] ${ann.number}: ${ann.subject}`,
            body: ann.body,
            sentAt: ann.sentAt
          }}
        />
      </div>
    </Modal>
  );
}
