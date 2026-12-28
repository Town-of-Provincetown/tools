import type { ParticipationStatus } from '../../types/domain';
import { participationLabel } from '../../utils/format';

export function ParticipationSelect({
  label,
  value,
  onChange
}: {
  label: string;
  value: ParticipationStatus;
  onChange: (status: ParticipationStatus) => void;
}) {
  return (
    <div className="wb-field">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as ParticipationStatus)}>
        {(['interested', 'invited', 'withdrawn'] as const).map((status) => (
          <option key={status} value={status}>
            {participationLabel[status]}
          </option>
        ))}
      </select>
    </div>
  );
}
