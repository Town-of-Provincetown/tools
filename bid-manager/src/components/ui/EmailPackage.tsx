import type { SimulatedEmail } from '../../types/domain';
import { formatDateTime } from '../../utils/format';
import { bidUrl } from '../../utils/links';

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
    <div className="wb-card wb-stack">
      <dl className="wb-facts">
        <dt>From</dt>
        <dd>{email.from || 'Town of Provincetown Bid Manager <bids@provincetown-ma.gov>'}</dd>
        <dt>To</dt>
        <dd>{toLabel}</dd>
        <dt>Subject</dt>
        <dd>
          <strong>{email.subject || '(No subject)'}</strong>
        </dd>
        {email.sentAt && (
          <>
            <dt>Sent</dt>
            <dd>{formatDateTime(email.sentAt)}</dd>
          </>
        )}
      </dl>

      <div className="wb-prose">
        <p>
          <strong>Town of Provincetown Bid Manager</strong> · {email.bidRef ?? 'Account Verification'}
          {email.bidRef && email.addendumNumber ? ` · ${email.addendumNumber}` : ''}
          {email.bidRef && email.bidTitle ? ` · ${email.bidTitle}` : ''}
        </p>
        <Lines text={email.body} />
        {email.code && (
          <p>
            Your 6-digit verification code: <strong className="wb-code">{email.code}</strong>
          </p>
        )}
      </div>

      <p className="wb-muted wb-small">
        {email.bidId ? (
          <>
            Read this bid at <span className="wb-code">{bidUrl(email.bidId)}</span>. Official procurement notice from
            the Town of Provincetown.
          </>
        ) : (
          'This code expires in 15 minutes. Any associated email on your Vendor team shares bid access.'
        )}
      </p>
    </div>
  );
}

/* Text with line breaks, one paragraph for each line. */
export function Lines({ text }: { text: string }) {
  return text
    .split('\n')
    .filter((line) => line.trim())
    .map((line, i) => <p key={i}>{line}</p>);
}
