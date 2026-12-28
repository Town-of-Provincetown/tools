import { useState } from 'react';
import { useApp } from '../../state/AppContext';
import type { BidStatus } from '../../types/domain';
import { Button } from '../ui/Button';
import { FieldError } from '../ui/FieldError';
import { Modal } from '../ui/Modal';

// A new bid starts with dates ahead of today, never in the past.
function daysAhead(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toLocaleDateString('en-CA');
}

export function NewBidModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { createBid } = useApp();

  const [refCode, setRefCode] = useState(() => `RFP-${daysAhead(0).slice(0, 7)}`);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [status, setStatus] = useState<BidStatus>('open');
  const [qaCutoffDate, setQaCutoffDate] = useState(() => daysAhead(14));
  const [dueDate, setDueDate] = useState(() => daysAhead(30));
  const [initialReqsText, setInitialReqsText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refCode.trim() || !title.trim()) {
      setError('Reference code and solicitation title are required.');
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
      <form id="new-bid-form" onSubmit={(e) => void handleSubmit(e)} className="wb-stack">
        <div className="wb-pair">
          <div className="wb-field">
            <label htmlFor="new-bid-ref">
              Reference Code
            </label>
            <input
              id="new-bid-ref"
              type="text"
              value={refCode}
              onChange={(e) => setRefCode(e.target.value)}
            />
          </div>
          <div className="wb-field">
            <label htmlFor="new-bid-status">
              Initial Status
            </label>
            <select
              id="new-bid-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as BidStatus)}
            >
              <option value="open">Open</option>
              <option value="draft">Draft</option>
              <option value="closed">Closed</option>
            </select>
          </div>
        </div>

        <div className="wb-field">
          <label htmlFor="new-bid-title">
            Solicitation Title
          </label>
          <FieldError error={error}>
            <input
              id="new-bid-title"
              type="text"
              placeholder="MacMillan Pier Piling Inspection & Repair"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError(null);
              }}
            />
          </FieldError>
        </div>

        <div className="wb-field">
          <label htmlFor="new-bid-summary">
            Scope Summary
          </label>
          <textarea
            id="new-bid-summary"
            rows={3}
            placeholder="Brief description of project scope, deliverables, and site conditions..."
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
          />
        </div>

        <div className="wb-pair">
          <div className="wb-field">
            <label htmlFor="new-bid-qa-cutoff">
              Q&amp;A Cutoff Date
            </label>
            <input
              id="new-bid-qa-cutoff"
              type="date"
              value={qaCutoffDate}
              onChange={(e) => setQaCutoffDate(e.target.value)}
            />
          </div>
          <div className="wb-field">
            <label htmlFor="new-bid-due">
              Bid Due Date
            </label>
            <input
              id="new-bid-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
        </div>

        <div className="wb-field">
          <label htmlFor="new-bid-reqs">
            Initial Requirements <small>(one per line, optional)</small>
          </label>
          <textarea
            id="new-bid-reqs"
            rows={3}
            placeholder={'Valid Massachusetts Contractor License\nSigned Non-Collusion Certificate'}
            value={initialReqsText}
            onChange={(e) => setInitialReqsText(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}
