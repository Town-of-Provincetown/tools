import { useMemo, useState } from 'react';
import { useApp } from '../../state/AppContext';
import { Button } from '../ui/Button';
import { FieldError } from '../ui/FieldError';
import { Modal } from '../ui/Modal';

export function VendorModal({
  open,
  vendorId,
  onClose
}: {
  open: boolean;
  vendorId?: string;
  onClose: () => void;
}) {
  const { snapshot, saveVendor } = useApp();

  const existing = useMemo(
    () => (vendorId && snapshot ? snapshot.vendors.find((v) => v.id === vendorId) ?? null : null),
    [snapshot, vendorId]
  );

  const [name, setName] = useState(existing?.name ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Vendor organization name is required.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await saveVendor({
        id: existing?.id,
        name: name.trim(),
        notes: notes.trim()
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save vendor.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={existing ? `Edit ${existing.name}` : 'Create Vendor Organization'}
      subtitle="Vendor organizations group multiple team emails under shared bid access."
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="vendor-form" variant="primary" disabled={submitting}>
            {submitting ? 'Saving...' : existing ? 'Save Vendor' : 'Create Vendor'}
          </Button>
        </>
      }
    >
      <form id="vendor-form" onSubmit={(e) => void handleSubmit(e)} className="wb-stack">
        <div className="wb-field">
          <label htmlFor="vendor-name">
            Vendor Name
          </label>
          <FieldError error={error}>
            <input
              id="vendor-name"
              type="text"
              placeholder="North Shore Harbor Welding LLC"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
            />
          </FieldError>
        </div>

        <div className="wb-field">
          <label htmlFor="vendor-notes">
            Notes <small>(optional)</small>
          </label>
          <textarea
            id="vendor-notes"
            rows={3}
            placeholder="Specialties, certifications, or municipal vendor notes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}
