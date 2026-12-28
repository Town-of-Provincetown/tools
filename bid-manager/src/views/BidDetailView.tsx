import { useMemo, useState } from 'react';
import { useApp, type BidTab } from '../state/AppContext';
import type { BidStatus } from '../types/domain';
import { formatDate, formatDateTime, participationLabel, plural, statusLabel, statusTone } from '../utils/format';
import { bidUrl, routeHash } from '../utils/links';
import { Button } from '../components/ui/Button';
import { Callout } from '../components/ui/Callout';
import { Choices } from '../components/ui/Choices';
import { Lines } from '../components/ui/EmailPackage';
import { EmptyState } from '../components/ui/EmptyState';
import { FieldError } from '../components/ui/FieldError';
import { ParticipationSelect } from '../components/ui/ParticipationSelect';
import { ParticipationPill, Pill, VerifiedPill } from '../components/ui/Pill';

type QaFilter = 'all' | 'open' | 'answered';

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
          <Button variant="primary" onClick={() => navigate({ page: 'bids' })}>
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
    const url = bidUrl(bid.id);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
      notify('Bid link copied to clipboard.', 'success');
    } catch {
      notify(`Copy this link: ${url}`);
    }
  };

  const handlePostQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionText.trim()) {
      setQuestionError('Enter a question before posting to the forum.');
      return;
    }
    setQuestionError(null);
    setSubmittingQuestion(true);
    try {
      await postQuestion(bid.id, questionText);
      setQuestionText('');
    } catch (err) {
      setQuestionError(err instanceof Error ? err.message : 'Unable to post question.');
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

  const participateButton = (
    <Button variant="primary" onClick={() => startParticipate(bid.id)}>
      Participate
    </Button>
  );
  const joined = isManager || isParticipating;

  return (
    <div className="wb-stack" data-gap="wide">
      <div className="wb-row wb-between">
        <a className="wb-link" href={routeHash({ page: 'bids' })}>
          ← All Bids
        </a>
        <Button size="sm" onClick={() => void handleCopyLink()}>
          Copy Bid Link
        </Button>
      </div>

      <section aria-label="Solicitation summary" className="wb-stack" data-gap="wide">
        <div className="wb-heading">
          <div>
            <div className="wb-row">
              <strong className="wb-muted">{bid.refCode}</strong>
              <Pill tone={statusTone(bid.status)}>{statusLabel(bid.status)}</Pill>
              {!isManager && myParticipation && <ParticipationPill status={myParticipation.status} />}
            </div>
            <h1>{bid.title}</h1>
            <p>{bid.summary}</p>
          </div>

          {isManager ? (
            <div className="wb-field">
              <label htmlFor="bid-status-select">Solicitation Status</label>
              <select
                id="bid-status-select"
                value={bid.status}
                onChange={(e) => void updateBidStatus(bid.id, e.target.value as BidStatus)}
              >
                <option value="draft">Draft</option>
                <option value="open">Open</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          ) : (
            <div className="wb-row">
              {isParticipating && currentVendor && (
                <span className="wb-muted">
                  {currentVendor.name} · {plural(teamMembers.length, 'team member')}
                </span>
              )}
              {bid.status !== 'open' ? (
                <Button disabled>{bid.status === 'closed' ? 'Bid Closed' : 'Bid Not Open'}</Button>
              ) : isParticipating ? (
                <Button onClick={() => void withdrawParticipation(bid.id)}>Withdraw</Button>
              ) : (
                participateButton
              )}
            </div>
          )}
        </div>

        <dl className="wb-facts" data-kind="row">
          <div>
            <dt>Q&amp;A Cutoff</dt>
            <dd>{formatDate(bid.qaCutoffAt)}</dd>
          </div>
          <div>
            <dt>Bid Due</dt>
            <dd>{formatDate(bid.dueAt)}</dd>
          </div>
          <div>
            <dt>Participating Vendors</dt>
            <dd>{interestedCount}</dd>
          </div>
        </dl>
      </section>

      <div className="wb-row">
        <Choices<BidTab>
          label="Solicitation sections"
          value={tab}
          onChange={(nextTab) => navigate({ page: 'bid', bidId: bid.id, tab: nextTab })}
          items={[
            { id: 'requirements', label: 'Requirements', count: bid.requirements.length },
            { id: 'vendors', label: isManager ? 'Vendors' : 'Participation', count: interestedCount },
            { id: 'qa', label: 'Q&A Forum', count: bid.questions.length },
            { id: 'announcements', label: 'Announcements', count: bid.announcements.length }
          ]}
        />
        {isManager && unansweredCount > 0 && <Pill tone="pending">{unansweredCount} unanswered</Pill>}
      </div>

      {tab === 'requirements' && (
        <section className="wb-stack">
          <div className="wb-heading">
            <div>
              <h2>Solicitation Requirements</h2>
              <p>Technical, compliance, schedule, and pricing criteria governing this bid.</p>
            </div>
            {isManager && (
              <Button variant="primary" onClick={() => openModal({ type: 'req', bidId: bid.id })}>
                + Add Requirement
              </Button>
            )}
          </div>

          {bid.requirements.length === 0 ? (
            <EmptyState
              title="No requirements listed"
              description="Requirements define what vendors must satisfy to submit a compliant response."
            />
          ) : (
            <div className="wb-rows">
              {bid.requirements.map((req) => (
                <div key={req.id}>
                  <div className="wb-row wb-between">
                    <div className="wb-row">
                      <strong className="wb-muted">{req.code}</strong>
                      <Pill tone={req.mandatory ? 'pending' : 'closed'}>
                        {req.mandatory ? 'Mandatory' : 'Optional'}
                      </Pill>
                      <span className="wb-muted wb-small">
                        {req.category}
                        {req.docRef && ` · ${req.docRef}`}
                      </span>
                    </div>
                    {isManager && (
                      <div className="wb-row">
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
                  <h3>{req.title}</h3>
                  <p className="wb-muted">{req.description}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'vendors' && isManager && (
        <section className="wb-stack">
          <div className="wb-heading">
            <div>
              <h2>Participating Vendors Roster</h2>
              <p>Every vendor’s associated team emails share access to Q&amp;A and receive addenda.</p>
            </div>
            <div className="wb-row">
              <Button onClick={() => navigate({ page: 'users' })}>Manage Users &amp; Emails</Button>
              <Button variant="primary" onClick={() => openModal({ type: 'invite', bidId: bid.id })}>
                + Add / Invite Vendor
              </Button>
            </div>
          </div>

          {bid.participations.length === 0 ? (
            <EmptyState
              title="No vendors associated yet"
              description="Invite a vendor by organization and email, or vendors can click Participate when open."
            />
          ) : (
            <table className="wb-table">
              <thead>
                <tr>
                  <th>Vendor</th>
                  <th>Users</th>
                  <th>Status</th>
                  <th>Note</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {bid.participations.map((p) => {
                  const vendor = getVendor(p.vendorId);
                  const users = getVendorUsers(p.vendorId);
                  return (
                    <tr key={p.vendorId}>
                      <th scope="row">
                        <div>
                          {vendor?.name ?? p.vendorId}
                          {vendor?.notes && <p className="wb-muted wb-small">{vendor.notes}</p>}
                        </div>
                      </th>
                      <td data-label="Users">
                        {users.length === 0 ? (
                          <span className="wb-muted">No emails assigned</span>
                        ) : (
                          <div className="wb-stack">
                            {users.map((u) => (
                              <div key={u.id} className="wb-row">
                                {u.email}
                                <VerifiedPill at={u.verifiedAt} />
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td data-label="Status">
                        <ParticipationSelect
                          label={`Status for ${vendor?.name ?? p.vendorId}`}
                          value={p.status}
                          onChange={(status) => void updateParticipationStatus(bid.id, p.vendorId, status)}
                        />
                      </td>
                      <td data-label="Note">
                        <div>
                          <p>{p.note || 'None'}</p>
                          <p className="wb-muted wb-small">{formatDateTime(p.respondedAt ?? p.invitedAt)}</p>
                        </div>
                      </td>
                      <td>
                        <Button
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
          )}
        </section>
      )}

      {tab === 'vendors' &&
        !isManager &&
        (currentVendor && myParticipation ? (
          <section className="wb-stack">
            <div className="wb-heading">
              <div>
                <h2>{currentVendor.name}</h2>
                <p>{participationLabel[myParticipation.status]}</p>
              </div>
            </div>
            {myParticipation.note && <Callout>{myParticipation.note}</Callout>}
            <h3>Team Emails Sharing Access ({teamMembers.length})</h3>
            <div className="wb-rows">
              {teamMembers.map((member) => (
                <div key={member.id} className="wb-row">
                  <strong>{member.email}</strong>
                  {member.name && <span className="wb-muted">{member.name}</span>}
                  <VerifiedPill at={member.verifiedAt} />
                </div>
              ))}
            </div>
          </section>
        ) : (
          <EmptyState
            title={bid.status === 'open' ? 'Your team is not participating yet' : 'Participation closed'}
            description={
              bid.status === 'open'
                ? `${interestedCount} vendor${interestedCount === 1 ? ' is' : 's are'} currently participating in ${bid.refCode}. Click Participate to join shared Q&A and receive addenda.`
                : `${bid.refCode} is closed to new vendor participation.`
            }
          />
        ))}

      {tab === 'qa' &&
        (!joined ? (
          bid.status === 'open' ? (
            <EmptyState
              title="Participate to access the Q&A Forum"
              description="Questions and official Town responses are shared among participating vendors on this solicitation."
            />
          ) : (
            <EmptyState
              title="Q&A Forum is closed"
              description="This solicitation is closed and no longer accepts new Q&A participation."
            />
          )
        ) : (
          <section className="wb-stack">
            <div className="wb-heading">
              <div>
                <h2>Shared Q&amp;A Forum</h2>
                <p>Questions appear immediately to all participating vendors with asker email attribution.</p>
              </div>
              <Choices
                label="Filter questions"
                value={qaFilter}
                onChange={setQaFilter}
                items={[
                  { id: 'all', label: 'All', count: bid.questions.length },
                  { id: 'open', label: 'Needs Response', count: unansweredCount },
                  { id: 'answered', label: 'Answered', count: answeredCount }
                ]}
              />
            </div>

            {!isManager && bid.status === 'open' && (
              <form onSubmit={(e) => void handlePostQuestion(e)} className="wb-card wb-stack">
                <div className="wb-field">
                  <label htmlFor="bid-question-input">Ask a Question</label>
                  <FieldError error={questionError}>
                    <textarea
                      id="bid-question-input"
                      rows={3}
                      placeholder="Ask for clarification on specifications, schedule, or compliance items..."
                      value={questionText}
                      onChange={(e) => {
                        setQuestionText(e.target.value);
                        if (questionError) setQuestionError(null);
                      }}
                    />
                  </FieldError>
                  <small>Posted immediately with your work email and {currentVendor?.name} attribution.</small>
                </div>
                <div className="wb-row">
                  <Button type="submit" variant="primary" disabled={submittingQuestion}>
                    {submittingQuestion ? 'Posting...' : 'Post Question'}
                  </Button>
                </div>
              </form>
            )}

            {!isManager && bid.status !== 'open' && (
              <Callout>This solicitation is closed; new questions cannot be posted.</Callout>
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
              filteredQuestions.map((q) => {
                const asker = getUser(q.userId);
                const vendor = getVendor(q.vendorId);
                const isEditing = !!editingAnswerIds[q.id];
                const draftText = answerDrafts[q.id] ?? q.answerText ?? '';
                const notifyChecked = notifyDrafts[q.id] ?? true;

                return (
                  <article key={q.id} className="wb-card wb-stack">
                    <div className="wb-row wb-between">
                      <div className="wb-row">
                        <strong className="wb-muted">{q.number}</strong>
                        <Pill tone={q.answerText ? 'open' : 'pending'}>
                          {q.answerText ? 'Answered' : 'Awaiting Response'}
                        </Pill>
                      </div>
                      <span className="wb-muted wb-small">{formatDateTime(q.askedAt)}</span>
                    </div>

                    <p>{q.questionText}</p>
                    <p className="wb-muted wb-small">
                      Asked by <strong>{asker?.email ?? 'Unknown email'}</strong> · {vendor?.name ?? 'Vendor'}
                    </p>

                    {q.answerText && !isEditing && (
                      <div className="wb-notice wb-stack">
                        <div className="wb-row wb-between">
                          <strong>Town Response · {q.answeredBy}</strong>
                          <span className="wb-muted wb-small">{formatDateTime(q.answeredAt)}</span>
                        </div>
                        <p>{q.answerText}</p>
                        {isManager && (
                          <div className="wb-row">
                            <Button
                              size="sm"
                              onClick={() => {
                                setAnswerDrafts((prev) => ({ ...prev, [q.id]: q.answerText ?? '' }));
                                setEditingAnswerIds((prev) => ({ ...prev, [q.id]: true }));
                              }}
                            >
                              Edit Response
                            </Button>
                          </div>
                        )}
                      </div>
                    )}

                    {isManager && (!q.answerText || isEditing) && (
                      <>
                        <div className="wb-field">
                          <label htmlFor={`answer-${q.id}`}>
                            {q.answerText ? 'Edit Official Response' : 'Post Official Response'}
                          </label>
                          <textarea
                            id={`answer-${q.id}`}
                            rows={3}
                            placeholder="Enter official answer for all participating vendors..."
                            value={draftText}
                            onChange={(e) => setAnswerDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                          />
                        </div>
                        <div className="wb-row wb-between">
                          <label className="wb-check">
                            <input
                              type="checkbox"
                              checked={notifyChecked}
                              onChange={(e) => setNotifyDrafts((prev) => ({ ...prev, [q.id]: e.target.checked }))}
                            />
                            <span>Email participating &amp; invited vendor contacts</span>
                          </label>
                          <div className="wb-row">
                            {isEditing && (
                              <Button
                                variant="ghost"
                                onClick={() => setEditingAnswerIds((prev) => ({ ...prev, [q.id]: false }))}
                              >
                                Cancel
                              </Button>
                            )}
                            <Button
                              variant="primary"
                              disabled={submittingAnswerId === q.id}
                              onClick={() => void handlePostAnswer(q.id, q.answerText)}
                            >
                              {submittingAnswerId === q.id ? 'Saving...' : 'Post Response'}
                            </Button>
                          </div>
                        </div>
                      </>
                    )}
                  </article>
                );
              })
            )}
          </section>
        ))}

      {tab === 'announcements' &&
        (!joined ? (
          bid.status === 'open' ? (
            <EmptyState
              title="Participate to view Announcements & Addenda"
              description="Issued addenda and announcement packages are delivered to participating vendors."
            />
          ) : (
            <EmptyState
              title="Announcements locked"
              description="This solicitation is closed to new vendor participation."
            />
          )
        ) : (
          <section className="wb-stack">
            <div className="wb-heading">
              <div>
                <h2>Announcements &amp; Addenda</h2>
                <p>Packaged addenda archived on the solicitation and delivered to targeted vendor emails.</p>
              </div>
              {isManager && (
                <Button variant="primary" onClick={() => openModal({ type: 'announcement', bidId: bid.id })}>
                  + New Announcement
                </Button>
              )}
            </div>

            {bid.announcements.length === 0 ? (
              <EmptyState
                title="No announcements issued yet"
                description="Package an announcement or addendum to deliver updates to participating vendor emails."
              />
            ) : (
              bid.announcements.map((ann) => (
                <article key={ann.id} className="wb-card wb-stack">
                  <div className="wb-heading">
                    <div>
                      <strong className="wb-muted">{ann.number}</strong>
                      <h3>{ann.subject}</h3>
                      <p className="wb-small">
                        Sent {formatDateTime(ann.sentAt)} · {plural(ann.vendorIds.length, 'vendor')} (
                        {plural(ann.recipients.length, 'email')})
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => openModal({ type: 'view-ann', bidId: bid.id, annId: ann.id })}
                    >
                      View Packaged Email
                    </Button>
                  </div>
                  <div className="wb-prose">
                    <Lines text={ann.body} />
                  </div>
                </article>
              ))
            )}
          </section>
        ))}
    </div>
  );
}
