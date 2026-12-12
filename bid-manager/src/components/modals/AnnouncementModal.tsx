import { useMemo, useState } from 'react';
import { MANAGER_EMAIL } from '../../api/mockData';
import { useApp } from '../../state/AppContext';
import type { RecipientScope } from '../../types/domain';
import { Button } from '../ui/Button';
import { EmailPackage } from '../ui/EmailPackage';
import { ErrorShake } from '../ui/ErrorShake';
import { Modal } from '../ui/Modal';

export function AnnouncementModal({
  open,
  bidId,
  onClose
}: {
  open: boolean;
  bidId: string;
  onClose: () => void;
}) {
  const { snapshot, getVendorUsers, sendAnnouncement } = useApp();

  const bid = useMemo(() => snapshot?.bids.find((b) => b.id === bidId) ?? null, [snapshot, bidId]);

  const [number, setNumber] = useState(() => `Addendum #${(bid?.announcements.length ?? 0) + 1}`);
  const [scope, setScope] = useState<RecipientScope>('interested');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [previewIso] = useState(() => new Date().toISOString());

  const { targetVendorIds, recipientEmails } = useMemo(() => {
    if (!bid) return { targetVendorIds: [] as string[], recipientEmails: [] as string[] };
    const matchingParts = bid.participations.filter((p) =>
      scope === 'interested_and_invited'
        ? p.status === 'interested' || p.status === 'invited'
        : p.status === 'interested'
    );
    const vIds = matchingParts.map((p) => p.vendorId);
    const emails: string[] = [];
    for (const vId of vIds) {
      for (const u of getVendorUsers(vId)) {
        if (!emails.includes(u.email)) emails.push(u.email);
      }
    }
    return { targetVendorIds: vIds, recipientEmails: emails };
  }, [bid, scope, getVendorUsers]);

  if (!bid) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !body.trim()) {
      setError('Subject line and announcement body are required.');
      setShakeKey((k) => k + 1);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await sendAnnouncement(bid.id, {
        number: number.trim() || `Addendum #${bid.announcements.length + 1}`,
        scope,
        subject: subject.trim(),
        body: body.trim()
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send announcement.');
      setShakeKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={`Package Announcement · ${bid.refCode}`}
      subtitle="Draft and send a formal announcement package to vendor team emails."
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="announcement-form" variant="primary" disabled={submitting}>
            {submitting ? 'Sending...' : `Send to ${recipientEmails.length} Email(s)`}
          </Button>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <form id="announcement-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="ann-number" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
                Addendum Label
              </label>
              <input
                id="ann-number"
                type="text"
                className="bm-input"
                value={number}
                onChange={(e) => setNumber(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="ann-scope" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
                Recipient Scope
              </label>
              <select
                id="ann-scope"
                className="bm-select"
                value={scope}
                onChange={(e) => setScope(e.target.value as RecipientScope)}
              >
                <option value="interested">Participating vendors only</option>
                <option value="interested_and_invited">Participating &amp; invited vendors</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="ann-subject" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
              Subject
            </label>
            <ErrorShake error={error} shakeKey={shakeKey}>
              <input
                id="ann-subject"
                type="text"
                className="bm-input t-input"
                placeholder="Clarification on staging access and due date"
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  if (error) setError(null);
                }}
              />
            </ErrorShake>
          </div>

          <div>
            <label htmlFor="ann-body" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
              Announcement Body
            </label>
            <textarea
              id="ann-body"
              rows={6}
              className="bm-textarea"
              placeholder="Write the official notice to be archived on this bid and emailed to vendor teams..."
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                if (error) setError(null);
              }}
            />
          </div>

          <p className="text-xs text-[var(--mute)]">
            Targets <strong>{targetVendorIds.length}</strong>{' '}
            {targetVendorIds.length === 1 ? 'vendor' : 'vendors'} across{' '}
            <strong>{recipientEmails.length}</strong> email{' '}
            {recipientEmails.length === 1 ? 'address' : 'addresses'}.
          </p>
        </form>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--mute)]">
            Live Packaged Email Preview
          </p>
          <EmailPackage
            email={{
              kind: 'announcement',
              bidId: bid.id,
              bidRef: bid.refCode,
              bidTitle: bid.title,
              addendumNumber: number.trim() || `Addendum #${bid.announcements.length + 1}`,
              vendorCount: targetVendorIds.length,
              from: `Town of Provincetown Bid Manager <${MANAGER_EMAIL}>`,
              to: recipientEmails.length > 0 ? recipientEmails : ['(No matching vendor emails)'],
              subject: `[${bid.refCode}] ${number.trim() || 'Addendum'}: ${subject.trim() || 'Announcement preview'}`,
              body: body.trim() || 'Enter announcement details on the left to preview the packaged addendum.',
              sentAt: previewIso
            }}
          />
        </div>
      </div>
    </Modal>
  );
}
