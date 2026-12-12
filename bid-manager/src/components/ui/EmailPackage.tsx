import type { SimulatedEmail } from '../../types/domain';
import { formatDateTime } from '../../utils/format';

export function EmailPackage({ email }: { email: Omit<SimulatedEmail, 'id' | 'read'> }) {
  const recipients = email.to ?? [];
  let toLabel: string;
  if (recipients.length === 0) {
    toLabel = 'No recipient emails resolved';
  } else if (recipients.length === 1) {
    toLabel = recipients[0];
  } else if (email.vendorCount != null) {
    toLabel = `${email.vendorCount} vendor${email.vendorCount === 1 ? '' : 's'} (${recipients.length} emails via individualized BCC): ${recipients.join(', ')}`;
  } else {
    toLabel = `${recipients.length} recipients (individualized BCC): ${recipients.join(', ')}`;
  }

  return (
    <div className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      <div className="px-3.5 py-2.5 bg-[var(--surface-subtle)] border-b border-[var(--border)] text-xs grid gap-1">
        <div className="flex gap-2">
          <span className="min-w-[58px] font-semibold text-[var(--mute)]">From</span>
          <span className="text-[var(--ink)] break-words">
            {email.from || 'Town of Provincetown Bid Manager <bids@provincetown-ma.gov>'}
          </span>
        </div>
        <div className="flex gap-2">
          <span className="min-w-[58px] font-semibold text-[var(--mute)]">To</span>
          <span className="text-[var(--ink)] break-words">{toLabel}</span>
        </div>
        <div className="flex gap-2">
          <span className="min-w-[58px] font-semibold text-[var(--mute)]">Subject</span>
          <span className="text-[var(--ink)] font-semibold break-words">{email.subject || '(No subject)'}</span>
        </div>
        {email.sentAt && (
          <div className="flex gap-2">
            <span className="min-w-[58px] font-semibold text-[var(--mute)]">Sent</span>
            <span className="text-[var(--ink)]">{formatDateTime(email.sentAt)}</span>
          </div>
        )}
      </div>

      <div className="p-3.5 text-[13px] leading-relaxed text-[var(--ink)]">
        <div className="pb-2.5 mb-2.5 border-b border-[var(--border)] text-xs text-[var(--mute)]">
          {email.bidRef ? (
            <>
              <strong className="text-[var(--ink)]">Town of Provincetown Bid Manager</strong> · {email.bidRef}
              {email.addendumNumber ? ` · ${email.addendumNumber}` : ''}
              {email.bidTitle ? ` — ${email.bidTitle}` : ''}
            </>
          ) : (
            <>
              <strong className="text-[var(--ink)]">Town of Provincetown Bid Manager</strong> · Account Verification
            </>
          )}
        </div>

        <div className="whitespace-pre-line">{email.body}</div>

        {email.code && (
          <div className="my-2.5">
            <div className="text-xs text-[var(--mute)]">Your 6-digit verification code:</div>
            <div className="inline-block mt-1.5 px-3.5 py-2 rounded-[6px] bg-[var(--surface-subtle)] border border-[var(--border-strong)] font-mono text-xl font-bold tracking-[0.2em] text-[var(--ink)]">
              {email.code}
            </div>
          </div>
        )}

        <div className="pt-2.5 mt-3 border-t border-[var(--border)] text-xs text-[var(--mute)]">
          {email.bidId ? (
            <>
              Portal reference: <span className="font-mono">bid-manager/#bid/{email.bidId}</span> · Official procurement
              notice from Town of Provincetown.
            </>
          ) : (
            'This code expires in 15 minutes. Any associated email on your Vendor team shares bid access.'
          )}
        </div>
      </div>
    </div>
  );
}
