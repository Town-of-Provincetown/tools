import type { ReactNode } from 'react';
import type { ParticipationStatus } from '../../types/domain';
import { participationLabel, type Tone } from '../../utils/format';

const kinds: Record<Tone, string | undefined> = {
  open: 'ok',
  pending: 'warn',
  closed: undefined,
  info: undefined,
  danger: 'stop'
};

export function Pill({ tone = 'closed', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className="wb-status" data-kind={kinds[tone]}>
      {children}
    </span>
  );
}

const participationTone: Record<ParticipationStatus, Tone> = {
  interested: 'open',
  invited: 'info',
  withdrawn: 'closed'
};

export function ParticipationPill({ status }: { status: ParticipationStatus }) {
  return <Pill tone={participationTone[status]}>{participationLabel[status]}</Pill>;
}

export function VerifiedPill({ at }: { at: string | null }) {
  return <Pill tone={at ? 'open' : 'pending'}>{at ? 'Verified' : 'Invited'}</Pill>;
}
