import type { ParticipationStatus } from '../types/domain';

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  }).format(d);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(d);
}

export function statusLabel(status: string): string {
  const map: Record<string, string> = {
    open: 'Open',
    draft: 'Draft',
    closed: 'Closed',
    interested: 'Interested',
    invited: 'Invited',
    withdrawn: 'Withdrawn',
    answered: 'Answered',
    awaiting: 'Awaiting Response',
    verified: 'Verified',
    unverified: 'Unverified'
  };
  return map[status] ?? status;
}

export type Tone = 'open' | 'pending' | 'closed' | 'info' | 'danger';

export function statusTone(status: string): Tone {
  if (status === 'open' || status === 'interested' || status === 'answered' || status === 'verified') {
    return 'open';
  }
  if (status === 'draft' || status === 'invited' || status === 'awaiting' || status === 'unverified') {
    return 'pending';
  }
  if (status === 'withdrawn') {
    return 'danger';
  }
  return 'closed';
}

export function validateEmail(raw: string): { ok: true; email: string } | { ok: false; error: string } {
  const email = raw.trim().toLowerCase();
  if (!email) {
    return { ok: false, error: 'Enter an email address.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return { ok: false, error: 'Enter a valid email address (for example, name@example.com).' };
  }
  return { ok: true, email };
}

export const participationLabel: Record<ParticipationStatus, string> = {
  interested: 'Participating',
  invited: 'Invited',
  withdrawn: 'Withdrawn'
};

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}
