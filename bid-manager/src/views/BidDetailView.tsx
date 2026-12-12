import { useMemo, useState } from 'react';
import { useApp, type BidTab } from '../state/AppContext';
import type { BidStatus, ParticipationStatus } from '../types/domain';
import { formatDate, formatDateTime, statusLabel, statusTone } from '../utils/format';
import { Button } from '../components/ui/Button';
import { Callout } from '../components/ui/Callout';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorShake } from '../components/ui/ErrorShake';
import { ArrowLeftIcon } from '../components/ui/Icons';
import { Pill } from '../components/ui/Pill';
import { SlidingTabs } from '../components/ui/SlidingTabs';
import { StateSwap } from '../components/ui/StateSwap';
import { SuccessCheck } from '../components/ui/SuccessCheck';

type QaFilter = 'all' | 'open' | 'answered';

const participationTone: Record<ParticipationStatus, 'open' | 'info' | 'closed'> = {
  interested: 'open',
  invited: 'info',
  withdrawn: 'closed'
};

const participationLabel: Record<ParticipationStatus, string> = {
  interested: 'Participating',
  invited: 'Invited',
  withdrawn: 'Withdrawn'
};

export function BidDetailView({ bidId, tab }: { bidId: string; tab: BidTab }) {
  const {
    snapshot,
    navigate,
    openModal,
    notify,
    isManager,
    currentVendor,
    getUser,
    getVendor,
    getVendorUsers,
    getParticipation,
    startParticipate,
    withdrawParticipation,
    updateBidStatus,
    deleteRequirement,
    updateParticipationStatus,
    postQuestion,
    postAnswer
  } = useApp();

  const [qaFilter, setQaFilter] = useState<QaFilter>('all');
  const [questionText, setQuestionText] = useState('');
  const [questionError, setQuestionError] = useState<string | null>(null);
  const [questionShakeKey, setQuestionShakeKey] = useState(0);
  const [submittingQuestion, setSubmittingQuestion] = useState(false);

  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [notifyDrafts, setNotifyDrafts] = useState<Record<string, boolean>>({});
  const [editingAnswerIds, setEditingAnswerIds] = useState<Record<string, boolean>>({});
  const [submittingAnswerId, setSubmittingAnswerId] = useState<string | null>(null);

  const bid = useMemo(() => snapshot?.bids.find((b) => b.id === bidId) ?? null, [snapshot, bidId]);

  if (!snapshot) return null;

  if (!bid) {
    return (
      <EmptyState
        title="Solicitation not found"
        description="The requested bid record does not exist or may have been reset."
        action={
          <Button variant="primary" size="sm" onClick={() => navigate({ page: 'bids' })}>
            Back to All Bids
          </Button>
        }
      />
    );
  }

  const myParticipation = !isManager && currentVendor ? getParticipation(bid, currentVendor.id) : null;
  const isParticipating = !isManager && myParticipation?.status === 'interested' && !!currentVendor;
  const teamMembers = currentVendor ? getVendorUsers(currentVendor.id) : [];

  const interestedCount = bid.participations.filter((p) => p.status === 'interested').length;
  const unansweredCount = bid.questions.filter((q) => !q.answerText).length;
  const answeredCount = bid.questions.filter((q) => !!q.answerText).length;

  const filteredQuestions = bid.questions.filter((q) => {
    if (qaFilter === 'open') return !q.answerText;
    if (qaFilter === 'answered') return !!q.answerText;
    return true;
  });

  const handleCopyLink = async () => {
    const url = window.location.href;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
      notify('Bid link copied to clipboard.', 'success');
    } catch {
      notify('Bid link ready in address bar.');
    }
  };

  const handlePostQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionText.trim()) {
      setQuestionError('Enter a question before posting to the forum.');
      setQuestionShakeKey((k) => k + 1);
      return;
    }
    setQuestionError(null);
    setSubmittingQuestion(true);
    try {
      await postQuestion(bid.id, questionText);
      setQuestionText('');
    } catch (err) {
      setQuestionError(err instanceof Error ? err.message : 'Unable to post question.');
      setQuestionShakeKey((k) => k + 1);
    } finally {
      setSubmittingQuestion(false);
    }
  };

  const handlePostAnswer = async (questionId: string, existingAnswer?: string | null) => {
    const draft = (answerDrafts[questionId] ?? existingAnswer ?? '').trim();
    if (!draft) {
      notify('Enter a response before saving.');
      return;
    }
    setSubmittingAnswerId(questionId);
    try {
      const notifyVendors = notifyDrafts[questionId] ?? true;
      await postAnswer(bid.id, questionId, { answerText: draft, notifyVendors });
      setEditingAnswerIds((prev) => ({ ...prev, [questionId]: false }));
      setAnswerDrafts((prev) => {
        const next = { ...prev };
        delete next[questionId];
        return next;
      });
    } finally {
      setSubmittingAnswerId(null);
    }
  };

  const participationStateKey =
    bid.status !== 'open'
      ? `closed-${isParticipating ? 'yes' : 'no'}`
      : isParticipating
        ? 'participating'
        : 'participate';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate({ page: 'bids' })}>
          <ArrowLeftIcon className="h-4 w-4" />
          <span>All Bids</span>
        </Button>

        <Button variant="secondary" size="sm" onClick={() => void handleCopyLink()}>
          Copy Bid Link
        </Button>
      </div>

      {/* Unified Bid Title Box */}
      <section
        aria-label="Solicitation summary"
        className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-xs"
      >
        <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold uppercase tracking-wide text-[var(--mute)]">
                {bid.refCode}
              </span>
              <Pill tone={statusTone(bid.status)}>{statusLabel(bid.status)}</Pill>
              {!isManager && myParticipation?.status === 'invited' && <Pill tone="info">Invited</Pill>}
              {!isManager && bid.status !== 'open' && isParticipating && currentVendor && (
                <Pill tone="open">Participated · {currentVendor.name}</Pill>
              )}
            </div>

            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--ink)]">{bid.title}</h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--mute)]">{bid.summary}</p>
          </div>

          <div className="shrink-0 md:text-right">
            {isManager ? (
              <div className="inline-flex flex-col gap-1 text-left md:items-end">
                <label htmlFor="bid-status-select" className="text-xs font-medium text-[var(--mute)]">
                  Solicitation Status
                </label>
                <select
                  id="bid-status-select"
                  className="bm-select w-40"
                  value={bid.status}
                  onChange={(e) => void updateBidStatus(bid.id, e.target.value as BidStatus)}
                >
                  <option value="draft">Draft</option>
                  <option value="open">Open</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
            ) : (
              <div className="flex flex-col items-start gap-1.5 md:items-end">
                <StateSwap stateKey={participationStateKey}>
                  {bid.status !== 'open' ? (
                    <Button variant="secondary" disabled>
                      {bid.status === 'closed' ? 'Bid Closed' : 'Bid Not Open'}
                    </Button>
                  ) : isParticipating ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-[var(--open-bg)] px-3.5 py-2 text-sm font-semibold text-[var(--open-ink)]">
                        <SuccessCheck className="h-4 w-4" />
                        <span>Participating</span>
                      </span>
                      <Button variant="ghost" size="sm" onClick={() => void withdrawParticipation(bid.id)}>
                        Withdraw
                      </Button>
                    </div>
                  ) : (
                    <Button variant="primary" onClick={() => startParticipate(bid.id)}>
                      Participate
                    </Button>
                  )}
                </StateSwap>

                {isParticipating && currentVendor && (
                  <p className="text-xs text-[var(--mute)]">
                    {currentVendor.name} · {teamMembers.length} team {teamMembers.length === 1 ? 'member' : 'members'}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-[var(--border)] pt-4 sm:grid-cols-4">
          <div>
            <dt className="text-xs font-medium text-[var(--mute)]">Status</dt>
            <dd className="mt-0.5 text-sm font-semibold text-[var(--ink)]">{statusLabel(bid.status)}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--mute)]">Q&amp;A Cutoff</dt>
            <dd className="mt-0.5 text-sm font-semibold text-[var(--ink)]">{formatDate(bid.qaCutoffAt)}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--mute)]">Bid Due</dt>
            <dd className="mt-0.5 text-sm font-semibold text-[var(--ink)]">{formatDate(bid.dueAt)}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--mute)]">Participating Vendors</dt>
            <dd className="mt-0.5 text-sm font-semibold text-[var(--ink)]">
              {interestedCount} {interestedCount === 1 ? 'vendor' : 'vendors'}
            </dd>
          </div>
        </dl>
      </section>

      {/* Bid Section Tabs */}
      <SlidingTabs<BidTab>
        ariaLabel="Solicitation sections"
        activeId={tab}
        onChange={(nextTab) => navigate({ page: 'bid', bidId: bid.id, tab: nextTab })}
        items={[
          { id: 'requirements', label: 'Requirements', count: bid.requirements.length },
          {
            id: 'vendors',
            label: isManager ? 'Participating Vendors' : 'Participation',
            count: interestedCount
          },
          {
            id: 'qa',
            label: 'Q&A Forum',
            count: bid.questions.length,
            badge: isManager && unansweredCount > 0 ? <Pill tone="pending">{unansweredCount} open</Pill> : undefined
          },
          { id: 'announcements', label: 'Announcements', count: bid.announcements.length }
        ]}
      />

      {/* Tab Content */}
      {tab === 'requirements' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-[var(--ink)]">Solicitation Requirements</h2>
              <p className="text-xs text-[var(--mute)]">
                Technical, compliance, schedule, and pricing criteria governing this bid.
              </p>
            </div>
            {isManager && (
              <Button variant="primary" size="sm" onClick={() => openModal({ type: 'req', bidId: bid.id })}>
                + Add Requirement
              </Button>
            )}
          </div>

          {bid.requirements.length === 0 ? (
            <EmptyState
              title="No requirements listed"
              description="Requirements define what vendors must satisfy to submit a compliant response."
              action={
                isManager ? (
                  <Button variant="primary" size="sm" onClick={() => openModal({ type: 'req', bidId: bid.id })}>
                    + Add Requirement
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-3">
              {bid.requirements.map((req) => (
                <div
                  key={req.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[var(--primary)]">{req.code}</span>
                      <Pill tone="info">{req.category}</Pill>
                      <Pill tone={req.mandatory ? 'pending' : 'closed'}>
                        {req.mandatory ? 'Mandatory' : 'Optional'}
                      </Pill>
                      {req.docRef && <span className="text-xs text-[var(--mute)]">{req.docRef}</span>}
                    </div>
                    {isManager && (
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openModal({ type: 'req', bidId: bid.id, reqId: req.id })}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="danger-ghost"
                          size="sm"
                          onClick={() => void deleteRequirement(bid.id, req.id)}
                        >
                          Remove
                        </Button>
                      </div>
                    )}
                  </div>
                  <h3 className="mt-2 text-sm font-semibold text-[var(--ink)]">{req.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-[var(--mute)]">{req.description}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'vendors' && (
        <section className="space-y-4">
          {isManager ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--ink)]">Participating Vendors Roster</h2>
                  <p className="text-xs text-[var(--mute)]">
                    Every vendor’s associated team emails share access to Q&amp;A and receive addenda.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => navigate({ page: 'users' })}>
                    Manage Users &amp; Emails
                  </Button>
                  <Button variant="primary" size="sm" onClick={() => openModal({ type: 'invite', bidId: bid.id })}>
                    + Add / Invite Vendor
                  </Button>
                </div>
              </div>

              {bid.participations.length === 0 ? (
                <EmptyState
                  title="No vendors associated yet"
                  description="Invite a vendor by organization and email, or vendors can click Participate when open."
                  action={
                    <Button variant="primary" size="sm" onClick={() => openModal({ type: 'invite', bidId: bid.id })}>
                      + Add / Invite Vendor
                    </Button>
                  }
                />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--mute)]">
                        <th className="px-4 py-3">Vendor</th>
                        <th className="px-4 py-3">Associated Users</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Note &amp; Timestamp</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {bid.participations.map((p) => {
                        const vendor = getVendor(p.vendorId);
                        const users = getVendorUsers(p.vendorId);
                        return (
                          <tr key={p.vendorId} className="align-top">
                            <td className="px-4 py-3">
                              <p className="font-semibold text-[var(--ink)]">{vendor?.name ?? p.vendorId}</p>
                              {vendor?.notes && <p className="mt-0.5 text-xs text-[var(--mute)]">{vendor.notes}</p>}
                            </td>
                            <td className="px-4 py-3">
                              {users.length === 0 ? (
                                <span className="text-xs text-[var(--mute)]">No emails assigned</span>
                              ) : (
                                <ul className="space-y-1">
                                  {users.map((u) => (
                                    <li key={u.id} className="flex flex-wrap items-center gap-1.5 text-xs">
                                      <span className="font-medium text-[var(--ink)]">{u.email}</span>
                                      <Pill tone={u.verifiedAt ? 'open' : 'pending'}>
                                        {u.verifiedAt ? 'Verified' : 'Invited'}
                                      </Pill>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <select
                                aria-label={`Status for ${vendor?.name ?? p.vendorId}`}
                                className="bm-select w-36 text-xs"
                                value={p.status}
                                onChange={(e) =>
                                  void updateParticipationStatus(
                                    bid.id,
                                    p.vendorId,
                                    e.target.value as ParticipationStatus
                                  )
                                }
                              >
                                <option value="interested">Participating</option>
                                <option value="invited">Invited</option>
                                <option value="withdrawn">Withdrawn</option>
                              </select>
                            </td>
                            <td className="px-4 py-3 text-xs text-[var(--mute)]">
                              <p>{p.note || '—'}</p>
                              <p className="mt-0.5 text-[11px]">
                                {formatDateTime(p.respondedAt ?? p.invitedAt)}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openModal({ type: 'user', presetVendorId: p.vendorId })}
                              >
                                + Add User
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              {currentVendor && myParticipation ? (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-[var(--mute)]">
                        Your Organization
                      </p>
                      <h2 className="mt-1 text-lg font-semibold text-[var(--ink)]">{currentVendor.name}</h2>
                    </div>
                    <Pill tone={participationTone[myParticipation.status]}>
                      {participationLabel[myParticipation.status]}
                    </Pill>
                  </div>

                  {myParticipation.note && (
                    <p className="mt-3 rounded-lg bg-[var(--surface-subtle)] p-3 text-sm text-[var(--ink)]">
                      {myParticipation.note}
                    </p>
                  )}

                  <div className="mt-4 border-t border-[var(--border)] pt-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--mute)]">
                      Team Emails Sharing Access ({teamMembers.length})
                    </h3>
                    <ul className="mt-2 space-y-1.5">
                      {teamMembers.map((member) => (
                        <li key={member.id} className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="font-medium text-[var(--ink)]">{member.email}</span>
                          {member.name && <span className="text-xs text-[var(--mute)]">({member.name})</span>}
                          <Pill tone={member.verifiedAt ? 'open' : 'pending'}>
                            {member.verifiedAt ? 'Verified' : 'Invited'}
                          </Pill>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <EmptyState
                  title={bid.status === 'open' ? 'Your team is not participating yet' : 'Participation closed'}
                  description={
                    bid.status === 'open'
                      ? `${interestedCount} vendor${interestedCount === 1 ? ' is' : 's are'} currently participating in ${bid.refCode}. Click Participate to join shared Q&A and receive addenda.`
                      : `${bid.refCode} is closed to new vendor participation.`
                  }
                  action={
                    bid.status === 'open' ? (
                      <Button variant="primary" size="sm" onClick={() => startParticipate(bid.id)}>
                        Participate
                      </Button>
                    ) : undefined
                  }
                />
              )}
            </div>
          )}
        </section>
      )}

      {tab === 'qa' && (
        <section className="space-y-4">
          {!isManager && !isParticipating ? (
            bid.status === 'open' ? (
              <EmptyState
                title="Participate to access the Q&A Forum"
                description="Questions and official Town responses are shared among participating vendors on this solicitation."
                action={
                  <Button variant="primary" size="sm" onClick={() => startParticipate(bid.id)}>
                    Participate
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title="Q&A Forum is closed"
                description="This solicitation is closed and no longer accepts new Q&A participation."
              />
            )
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--ink)]">Shared Q&amp;A Forum</h2>
                  <p className="text-xs text-[var(--mute)]">
                    Questions appear immediately to all participating vendors with asker email attribution.
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All', count: bid.questions.length },
                      { id: 'open', label: 'Needs Response', count: unansweredCount },
                      { id: 'answered', label: 'Answered', count: answeredCount }
                    ] as const
                  ).map((item) => {
                    const active = qaFilter === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setQaFilter(item.id)}
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                          active
                            ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-ink)]'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--mute)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {item.label} ({item.count})
                      </button>
                    );
                  })}
                </div>
              </div>

              {!isManager && isParticipating && bid.status === 'open' && (
                <form
                  onSubmit={(e) => void handlePostQuestion(e)}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
                >
                  <label htmlFor="bid-question-input" className="block text-sm font-semibold text-[var(--ink)]">
                    Ask a Question
                  </label>
                  <p className="mt-0.5 text-xs text-[var(--mute)]">
                    Posted immediately with your work email and {currentVendor?.name} attribution.
                  </p>
                  <div className="mt-3">
                    <ErrorShake error={questionError} shakeKey={questionShakeKey}>
                      <textarea
                        id="bid-question-input"
                        rows={3}
                        className="bm-textarea t-input"
                        placeholder="Ask for clarification on specifications, schedule, or compliance items..."
                        value={questionText}
                        onChange={(e) => {
                          setQuestionText(e.target.value);
                          if (questionError) setQuestionError(null);
                        }}
                      />
                    </ErrorShake>
                  </div>
                  <div className="mt-3 flex justify-end">
                    <Button type="submit" variant="primary" size="sm" disabled={submittingQuestion}>
                      {submittingQuestion ? 'Posting...' : 'Post Question'}
                    </Button>
                  </div>
                </form>
              )}

              {!isManager && isParticipating && bid.status !== 'open' && (
                <Callout tone="info">This solicitation is closed; new questions cannot be posted.</Callout>
              )}

              {filteredQuestions.length === 0 ? (
                <EmptyState
                  title="No questions in this view"
                  description={
                    qaFilter === 'all'
                      ? 'No questions have been asked on this solicitation yet.'
                      : 'Switch filter tabs to see all posted Q&A threads.'
                  }
                />
              ) : (
                <div className="space-y-3">
                  {filteredQuestions.map((q) => {
                    const asker = getUser(q.userId);
                    const vendor = getVendor(q.vendorId);
                    const isEditing = !!editingAnswerIds[q.id];
                    const draftText = answerDrafts[q.id] ?? q.answerText ?? '';
                    const notifyChecked = notifyDrafts[q.id] ?? true;

                    return (
                      <article
                        key={q.id}
                        className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-[var(--primary)]">{q.number}</span>
                            <Pill tone={q.answerText ? 'open' : 'pending'}>
                              {q.answerText ? 'Answered' : 'Awaiting Response'}
                            </Pill>
                          </div>
                          <span className="text-xs text-[var(--mute)]">{formatDateTime(q.askedAt)}</span>
                        </div>

                        <p className="mt-2 text-xs font-medium text-[var(--mute)]">
                          Asked by <span className="text-[var(--ink)]">{asker?.email ?? 'Unknown email'}</span> ·{' '}
                          <span>{vendor?.name ?? 'Vendor'}</span>
                        </p>

                        <p className="mt-2 text-sm leading-relaxed text-[var(--ink)]">{q.questionText}</p>

                        {q.answerText && !isEditing && (
                          <div className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[var(--ink)]">
                                Town Response · {q.answeredBy}
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-[var(--mute)]">{formatDateTime(q.answeredAt)}</span>
                                {isManager && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      setAnswerDrafts((prev) => ({ ...prev, [q.id]: q.answerText ?? '' }));
                                      setEditingAnswerIds((prev) => ({ ...prev, [q.id]: true }));
                                    }}
                                  >
                                    Edit Response
                                  </Button>
                                )}
                              </div>
                            </div>
                            <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink)]">{q.answerText}</p>
                          </div>
                        )}

                        {isManager && (!q.answerText || isEditing) && (
                          <div className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
                            <label
                              htmlFor={`answer-${q.id}`}
                              className="block text-xs font-semibold text-[var(--ink)]"
                            >
                              {q.answerText ? 'Edit Official Response' : 'Post Official Response'}
                            </label>
                            <textarea
                              id={`answer-${q.id}`}
                              rows={3}
                              className="bm-textarea mt-2 bg-[var(--surface)]"
                              placeholder="Enter official answer for all participating vendors..."
                              value={draftText}
                              onChange={(e) => setAnswerDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                            />
                            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                              <label className="inline-flex items-center gap-2 text-xs text-[var(--mute)]">
                                <input
                                  type="checkbox"
                                  checked={notifyChecked}
                                  onChange={(e) =>
                                    setNotifyDrafts((prev) => ({ ...prev, [q.id]: e.target.checked }))
                                  }
                                />
                                <span>Email participating &amp; invited vendor contacts</span>
                              </label>
                              <div className="flex items-center gap-2">
                                {isEditing && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setEditingAnswerIds((prev) => ({ ...prev, [q.id]: false }))}
                                  >
                                    Cancel
                                  </Button>
                                )}
                                <Button
                                  variant="primary"
                                  size="sm"
                                  disabled={submittingAnswerId === q.id}
                                  onClick={() => void handlePostAnswer(q.id, q.answerText)}
                                >
                                  {submittingAnswerId === q.id ? 'Saving...' : 'Post Response'}
                                </Button>
                              </div>
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {tab === 'announcements' && (
        <section className="space-y-4">
          {!isManager && !isParticipating ? (
            bid.status === 'open' ? (
              <EmptyState
                title="Participate to view Announcements & Addenda"
                description="Issued addenda and announcement packages are delivered to participating vendors."
                action={
                  <Button variant="primary" size="sm" onClick={() => startParticipate(bid.id)}>
                    Participate
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title="Announcements locked"
                description="This solicitation is closed to new vendor participation."
              />
            )
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--ink)]">Announcements &amp; Addenda</h2>
                  <p className="text-xs text-[var(--mute)]">
                    Packaged addenda archived on the solicitation and delivered to targeted vendor emails.
                  </p>
                </div>
                {isManager && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => openModal({ type: 'announcement', bidId: bid.id })}
                  >
                    + New Announcement
                  </Button>
                )}
              </div>

              {bid.announcements.length === 0 ? (
                <EmptyState
                  title="No announcements issued yet"
                  description="Package an announcement or addendum to deliver updates to participating vendor emails."
                  action={
                    isManager ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => openModal({ type: 'announcement', bidId: bid.id })}
                      >
                        + New Announcement
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="space-y-3">
                  {bid.announcements.map((ann) => (
                    <article
                      key={ann.id}
                      className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Pill tone="info">{ann.number}</Pill>
                            <span className="text-xs text-[var(--mute)]">
                              Sent {formatDateTime(ann.sentAt)} · {ann.vendorIds.length}{' '}
                              {ann.vendorIds.length === 1 ? 'vendor' : 'vendors'} ({ann.recipients.length}{' '}
                              {ann.recipients.length === 1 ? 'email' : 'emails'})
                            </span>
                          </div>
                          <h3 className="mt-2 text-base font-semibold text-[var(--ink)]">{ann.subject}</h3>
                        </div>

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openModal({ type: 'view-ann', bidId: bid.id, annId: ann.id })}
                        >
                          View Packaged Email
                        </Button>
                      </div>

                      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--mute)]">
                        {ann.body}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
