import { useMemo, useState } from 'react';
import { useApp } from '../../state/AppContext';
import type { RequirementCategory } from '../../types/domain';
import { Button } from '../ui/Button';
import { FieldError } from '../ui/FieldError';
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
  const [submitting, setSubmitting] = useState(false);

  if (!bid) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Requirement title is required.');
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
      <form id="req-form" onSubmit={(e) => void handleSubmit(e)} className="wb-stack">
        <div className="wb-pair">
          <div className="wb-field">
            <label htmlFor="req-code">
              Code
            </label>
            <input
              id="req-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
          <div className="wb-field">
            <label htmlFor="req-category">
              Category
            </label>
            <select
              id="req-category"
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

        <div className="wb-field">
          <label htmlFor="req-title">
            Requirement Title
          </label>
          <FieldError error={error}>
            <input
              id="req-title"
              type="text"
              placeholder="Marine-grade 316 stainless hardware"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError(null);
              }}
            />
          </FieldError>
        </div>

        <div className="wb-field">
          <label htmlFor="req-desc">
            Detailed Specification
          </label>
          <textarea
            id="req-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="wb-field">
          <label htmlFor="req-docref">
            Document Reference
          </label>
          <input
            id="req-docref"
            type="text"
            placeholder="Section 3.2"
            value={docRef}
            onChange={(e) => setDocRef(e.target.value)}
          />
        </div>

        <label className="wb-check">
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
