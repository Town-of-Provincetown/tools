import { useMemo, useState } from 'react';
import { useApp } from '../../state/AppContext';
import type { RequirementCategory } from '../../types/domain';
import { Button } from '../ui/Button';
import { ErrorShake } from '../ui/ErrorShake';
import { Modal } from '../ui/Modal';

export function RequirementModal({
  open,
  bidId,
  reqId,
  onClose
}: {
  open: boolean;
  bidId: string;
  reqId?: string;
  onClose: () => void;
}) {
  const { snapshot, saveRequirement } = useApp();

  const bid = useMemo(() => snapshot?.bids.find((b) => b.id === bidId) ?? null, [snapshot, bidId]);
  const existing = useMemo(
    () => (reqId && bid ? bid.requirements.find((r) => r.id === reqId) ?? null : null),
    [bid, reqId]
  );

  const defaultCode = useMemo(() => {
    if (existing) return existing.code;
    const nextNum = (bid?.requirements.length ?? 0) + 1;
    return `REQ-${String(nextNum).padStart(2, '0')}`;
  }, [existing, bid]);

  const [code, setCode] = useState(defaultCode);
  const [category, setCategory] = useState<RequirementCategory>(existing?.category ?? 'Technical');
  const [title, setTitle] = useState(existing?.title ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [docRef, setDocRef] = useState(existing?.docRef ?? '');
  const [mandatory, setMandatory] = useState(existing?.mandatory ?? true);
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  if (!bid) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Requirement title is required.');
      setShakeKey((k) => k + 1);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await saveRequirement(bid.id, {
        id: existing?.id,
        code: code.trim() || defaultCode,
        category,
        title: title.trim(),
        description: description.trim(),
        docRef: docRef.trim(),
        mandatory
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save requirement.');
      setShakeKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={existing ? `Edit ${existing.code}` : `Add Requirement · ${bid.refCode}`}
      subtitle={bid.title}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="req-form" variant="primary" disabled={submitting}>
            {submitting ? 'Saving...' : existing ? 'Save Changes' : 'Add Requirement'}
          </Button>
        </>
      }
    >
      <form id="req-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="req-code" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
              Code
            </label>
            <input
              id="req-code"
              type="text"
              className="bm-input font-mono"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="req-category" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
              Category
            </label>
            <select
              id="req-category"
              className="bm-select"
              value={category}
              onChange={(e) => setCategory(e.target.value as RequirementCategory)}
            >
              <option value="Technical">Technical</option>
              <option value="Compliance">Compliance</option>
              <option value="Schedule">Schedule</option>
              <option value="Pricing">Pricing</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="req-title" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
            Requirement Title
          </label>
          <ErrorShake error={error} shakeKey={shakeKey}>
            <input
              id="req-title"
              type="text"
              className="bm-input t-input"
              placeholder="Marine-grade 316 stainless hardware"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError(null);
              }}
            />
          </ErrorShake>
        </div>

        <div>
          <label htmlFor="req-desc" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
            Detailed Specification
          </label>
          <textarea
            id="req-desc"
            rows={3}
            className="bm-textarea"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="req-docref" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
            Document Reference
          </label>
          <input
            id="req-docref"
            type="text"
            className="bm-input"
            placeholder="Section 3.2"
            value={docRef}
            onChange={(e) => setDocRef(e.target.value)}
          />
        </div>

        <label className="inline-flex items-center gap-2 text-sm text-[var(--ink)]">
          <input
            type="checkbox"
            checked={mandatory}
            onChange={(e) => setMandatory(e.target.checked)}
          />
          <span>Mandatory requirement</span>
        </label>
      </form>
    </Modal>
  );
}
