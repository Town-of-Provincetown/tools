import { useMemo, useState } from 'react';
import { useApp } from '../../state/AppContext';
import { Button } from '../ui/Button';
import { Callout } from '../ui/Callout';
import { ErrorShake } from '../ui/ErrorShake';
import { Modal } from '../ui/Modal';
import { StepSlide } from '../ui/StepSlide';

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
  const [emailShakeKey, setEmailShakeKey] = useState(0);

  const [sentEmail, setSentEmail] = useState('');
  const [codeHint, setCodeHint] = useState<string | undefined>(undefined);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [codeShakeKey, setCodeShakeKey] = useState(0);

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
      setEmailShakeKey((k) => k + 1);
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
      setCodeShakeKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const step1 = (
    <form id="auth-step-1-form" onSubmit={(e) => void handleRequestCode(e)} className="space-y-4">
      <div>
        <label htmlFor="auth-email" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
          Email Address
        </label>
        <ErrorShake error={emailError} shakeKey={emailShakeKey}>
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            className="bm-input t-input"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (emailError) setEmailError(null);
            }}
          />
        </ErrorShake>
        <p className="mt-1.5 text-xs text-[var(--mute)]">
          Any valid email address is supported. Your vendor team identity is linked to your email.
        </p>
      </div>
    </form>
  );

  const step2 = (
    <form id="auth-step-2-form" onSubmit={(e) => void handleVerify(e)} className="space-y-4">
      <Callout
        tone="info"
        title={`Verification code sent to ${sentEmail}`}
        actions={
          <div className="flex flex-wrap gap-2">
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

      <div>
        <label htmlFor="auth-code" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
          6-Digit Code
        </label>
        <ErrorShake error={codeError} shakeKey={codeShakeKey}>
          <input
            id="auth-code"
            type="text"
            inputMode="numeric"
            maxLength={6}
            className="bm-input t-input font-mono tracking-widest"
            placeholder="000000"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              if (codeError) setCodeError(null);
            }}
          />
        </ErrorShake>
      </div>

      {(!existingUser || !existingUser.name) && (
        <div>
          <label htmlFor="auth-name" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
            Your Name <span className="font-normal text-[var(--mute)]">(optional)</span>
          </label>
          <input
            id="auth-name"
            type="text"
            className="bm-input"
            placeholder="Alex Morgan"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
      )}

      {(!existingUser || !existingUser.vendorId) && (
        <div>
          <label htmlFor="auth-company" className="mb-1.5 block text-sm font-medium text-[var(--ink)]">
            Vendor / Company Name <span className="font-normal text-[var(--mute)]">(optional)</span>
          </label>
          <input
            id="auth-company"
            type="text"
            className="bm-input"
            placeholder="Cape Marine Services LLC"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
          />
          {targetBid && (
            <p className="mt-1 text-xs text-[var(--mute)]">
              You can also enter or confirm your vendor organization on the Participate step right after signing in.
            </p>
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
      <StepSlide step={step} step1={step1} step2={step2} />
    </Modal>
  );
}
