import { useMemo, useState } from 'react';
import { useApp } from '../../state/AppContext';
import { Button } from '../ui/Button';
import { Callout } from '../ui/Callout';
import { FieldError } from '../ui/FieldError';
import { Modal } from '../ui/Modal';

export function AuthModal({
  open,
  targetBidId,
  onClose
}: {
  open: boolean;
  targetBidId?: string;
  onClose: () => void;
}) {
  const { snapshot, requestAuthCode, verifyAuthCode, openInbox } = useApp();

  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);

  const [sentEmail, setSentEmail] = useState('');
  const [codeHint, setCodeHint] = useState<string | undefined>(undefined);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const targetBid = useMemo(
    () => (targetBidId ? snapshot?.bids.find((b) => b.id === targetBidId) ?? null : null),
    [snapshot, targetBidId]
  );

  const existingUser = useMemo(() => {
    if (!sentEmail || !snapshot) return null;
    return snapshot.users.find((u) => u.email.toLowerCase() === sentEmail.toLowerCase()) ?? null;
  }, [snapshot, sentEmail]);

  const subtitle = targetBid
    ? `Sign in with your email to participate in ${targetBid.refCode}.`
    : 'Enter your email address to receive a one-time 6-digit verification code.';

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    setSubmitting(true);
    try {
      const res = await requestAuthCode(email);
      setSentEmail(res.email);
      setCodeHint(res.codeHint);
      setCode('');
      setCodeError(null);
      setStep(2);
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Enter a valid email address.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError(null);
    setSubmitting(true);
    try {
      await verifyAuthCode({
        email: sentEmail,
        code,
        name: name.trim() || undefined,
        company: company.trim() || undefined
      });
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const step1 = (
    <form id="auth-step-1-form" onSubmit={(e) => void handleRequestCode(e)} className="wb-stack">
      <div className="wb-field">
        <label htmlFor="auth-email">
          Email Address
        </label>
        <FieldError error={emailError}>
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (emailError) setEmailError(null);
            }}
          />
        </FieldError>
        <small>
          Any valid email address is supported. Your vendor team identity is linked to your email.
        </small>
      </div>
    </form>
  );

  const step2 = (
    <form id="auth-step-2-form" onSubmit={(e) => void handleVerify(e)} className="wb-stack">
      <Callout
        tone="info"
        title={`Verification code sent to ${sentEmail}`}
        actions={
          <div className="wb-row">
            {codeHint && (
              <Button type="button" variant="secondary" size="sm" onClick={() => setCode(codeHint)}>
                Fill code ({codeHint})
              </Button>
            )}
            <Button type="button" variant="ghost" size="sm" onClick={() => void openInbox()}>
              Open Inbox
            </Button>
          </div>
        }
      >
        {codeHint
          ? `Preview code for testing: ${codeHint}. Enter it below or check the Simulated Inbox.`
          : 'Check your inbox for the 6-digit code.'}
      </Callout>

      <div className="wb-field">
        <label htmlFor="auth-code">
          6-Digit Code
        </label>
        <FieldError error={codeError}>
          <input
            id="auth-code"
            type="text"
            inputMode="numeric"
            maxLength={6}
            placeholder="000000"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              if (codeError) setCodeError(null);
            }}
          />
        </FieldError>
      </div>

      {(!existingUser || !existingUser.name) && (
        <div className="wb-field">
          <label htmlFor="auth-name">
            Your Name <small>(optional)</small>
          </label>
          <input
            id="auth-name"
            type="text"
            placeholder="Alex Morgan"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
      )}

      {(!existingUser || !existingUser.vendorId) && (
        <div className="wb-field">
          <label htmlFor="auth-company">
            Vendor / Company Name <small>(optional)</small>
          </label>
          <input
            id="auth-company"
            type="text"
            placeholder="Cape Marine Services LLC"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
          />
          {targetBid && (
            <small>
              You can also enter or confirm your vendor organization on the Participate step right after signing in.
            </small>
          )}
        </div>
      )}
    </form>
  );

  const footer =
    step === 1 ? (
      <>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" form="auth-step-1-form" variant="primary" disabled={submitting}>
          {submitting ? 'Sending...' : 'Send Sign-In Code'}
        </Button>
      </>
    ) : (
      <>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setCodeError(null);
            setStep(1);
          }}
        >
          Back
        </Button>
        <Button type="submit" form="auth-step-2-form" variant="primary" disabled={submitting}>
          {submitting ? 'Verifying...' : 'Verify & Sign In'}
        </Button>
      </>
    );

  return (
    <Modal open={open} onClose={onClose} title="Sign in with your email" subtitle={subtitle} footer={footer}>
      {step === 1 ? step1 : step2}
    </Modal>
  );
}
