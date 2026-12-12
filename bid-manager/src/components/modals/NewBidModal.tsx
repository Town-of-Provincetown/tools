import { useState } from 'react';
import { useApp } from '../../state/AppContext';
import type { BidStatus } from '../../types/domain';
import { Button } from '../ui/Button';
import { ErrorShake } from '../ui/ErrorShake';
import { Modal } from '../ui/Modal';

export function NewBidModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { createBid } = useApp();

  const [refCode, setRefCode] = useState('RFP-2026-06');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [status, setStatus] = useState<BidStatus>('open');
  const [qaCutoffDate, setQaCutoffDate] = useState('2026-06-15');
  const [dueDate, setDueDate] = useState('2026-06-30');
  const [initialReqsText, setInitialReqsText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refCode.trim() || !title.trim()) {
      setError('Reference code and solicitation title are required.');
      setShakeKey((k) => k + 1);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const initialRequirements = initialReqsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      await createBid({
        refCode: refCode.trim(),
        title: title.trim(),
        summary: summary.trim(),
        status,
        qaCutoffDate,
        dueDate,
        initialRequirements
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create solicitation.');
      setShakeKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create New Solicitation"
      subtitle="Configure solicitation metadata and starter requirements."
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="new-bid-form" variant="primary" disabled={submitting}>
            {submitting ? 'Creating...' : 'Create Bid'}
          </Button>
        </>
      }
    >
      <form id="new-bid-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="new-bid-ref" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
              Reference Code
            </label>
            <input
              id="new-bid-ref"
              type="text"
              className="bm-input font-mono"
              value={refCode}
              onChange={(e) => setRefCode(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="new-bid-status" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
              Initial Status
            </label>
            <select
              id="new-bid-status"
              className="bm-select"
              value={status}
              onChange={(e) => setStatus(e.target.value as BidStatus)}
            >
              <option value="open">Open</option>
              <option value="draft">Draft</option>
              <option value="closed">Closed</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="new-bid-title" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
            Solicitation Title
          </label>
          <ErrorShake error={error} shakeKey={shakeKey}>
            <input
              id="new-bid-title"
              type="text"
              className="bm-input t-input"
              placeholder="MacMillan Pier Piling Inspection & Repair"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError(null);
              }}
            />
          </ErrorShake>
        </div>

        <div>
          <label htmlFor="new-bid-summary" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
            Scope Summary
          </label>
          <textarea
            id="new-bid-summary"
            rows={3}
            className="bm-textarea"
            placeholder="Brief description of project scope, deliverables, and site conditions..."
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="new-bid-qa-cutoff" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
              Q&amp;A Cutoff Date
            </label>
            <input
              id="new-bid-qa-cutoff"
              type="date"
              className="bm-input"
              value={qaCutoffDate}
              onChange={(e) => setQaCutoffDate(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="new-bid-due" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
              Bid Due Date
            </label>
            <input
              id="new-bid-due"
              type="date"
              className="bm-input"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label htmlFor="new-bid-reqs" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
            Initial Requirements <span className="font-normal text-[var(--mute)]">(one per line, optional)</span>
          </label>
          <textarea
            id="new-bid-reqs"
            rows={3}
            className="bm-textarea"
            placeholder={'Valid Massachusetts Contractor License\nSigned Non-Collusion Certificate'}
            value={initialReqsText}
            onChange={(e) => setInitialReqsText(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}
