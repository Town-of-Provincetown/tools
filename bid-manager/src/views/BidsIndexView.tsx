import { useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import type { BidStatus } from '../types/domain';
import { formatDate, plural, statusLabel, statusTone } from '../utils/format';
import { routeHash } from '../utils/links';
import { Button } from '../components/ui/Button';
import { Callout } from '../components/ui/Callout';
import { Choices, type Choice } from '../components/ui/Choices';
import { EmptyState } from '../components/ui/EmptyState';
import { ParticipationPill, Pill } from '../components/ui/Pill';

type StatusFilter = 'all' | BidStatus;

export function BidsIndexView() {
  const {
    snapshot,
    openModal,
    isManager,
    currentUser,
    currentVendor,
    getParticipation
  } = useApp();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');

  const visibleBaseBids = useMemo(() => {
    if (!snapshot) return [];
    const list = isManager ? snapshot.bids : snapshot.bids.filter((b) => b.status !== 'draft');
    const order: Record<BidStatus, number> = { open: 0, draft: 1, closed: 2 };
    return [...list].sort((a, b) => order[a.status] - order[b.status]);
  }, [snapshot, isManager]);

  const counts = useMemo(() => {
    return {
      all: visibleBaseBids.length,
      open: visibleBaseBids.filter((b) => b.status === 'open').length,
      draft: visibleBaseBids.filter((b) => b.status === 'draft').length,
      closed: visibleBaseBids.filter((b) => b.status === 'closed').length
    };
  }, [visibleBaseBids]);

  const filteredBids = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visibleBaseBids.filter((bid) => {
      if (statusFilter !== 'all' && bid.status !== statusFilter) return false;
      if (!q) return true;
      return (
        bid.refCode.toLowerCase().includes(q) ||
        bid.title.toLowerCase().includes(q) ||
        bid.summary.toLowerCase().includes(q)
      );
    });
  }, [visibleBaseBids, statusFilter, query]);

  if (!snapshot) return null;

  const filters: Array<Choice<StatusFilter>> = [
    { id: 'all', label: 'All Bids', count: counts.all },
    { id: 'open', label: 'Open', count: counts.open },
    ...(isManager ? [{ id: 'draft' as const, label: 'Draft', count: counts.draft }] : []),
    { id: 'closed', label: 'Closed', count: counts.closed }
  ];

  return (
    <div className="wb-stack" data-gap="wide">
      <div className="wb-heading">
        <div>
          <h1>Solicitations &amp; Bids</h1>
          <p>
            {isManager
              ? 'Manage active town solicitations, vendor participation, Q&A responses, and addenda packages.'
              : 'Browse open solicitations, inspect technical requirements, and join shared vendor Q&A.'}
          </p>
        </div>
        {isManager && (
          <Button variant="primary" onClick={() => openModal({ type: 'new-bid' })}>
            + New Bid
          </Button>
        )}
      </div>

      {!isManager && !currentUser && (
        <Callout
          title="Sign in with your email"
          actions={
            <Button variant="primary" onClick={() => openModal({ type: 'auth' })}>
              Sign in with your email
            </Button>
          }
        >
          Verify your email address with a one-time 6-digit code to view bids your team is participating in, or click{' '}
          <strong>Participate</strong> inside any open solicitation.
        </Callout>
      )}

      {!isManager && currentUser && !currentVendor && (
        <Callout tone="warning" title="No vendor profile assigned yet">
          You are signed in as <strong>{currentUser.email}</strong>. Click <strong>Participate</strong> on any open
          bid to create or attach your vendor organization, or ask a Town administrator to assign you in the Users Control
          Panel.
        </Callout>
      )}

      <div className="wb-row wb-between">
        <Choices label="Filter bids by status" items={filters} value={statusFilter} onChange={setStatusFilter} />
        <div className="wb-field">
          <input
            type="search"
            placeholder="Code, title or scope"
            aria-label="Search bids"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {filteredBids.length === 0 ? (
        <EmptyState
          title="No matching solicitations"
          description={
            query
              ? 'Try clearing your search filter or switching solicitation status tabs.'
              : 'No solicitations match the selected status filter.'
          }
          action={
            query || statusFilter !== 'all' ? (
              <Button
                onClick={() => {
                  setQuery('');
                  setStatusFilter('all');
                }}
              >
                Reset filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="wb-stack">
          {filteredBids.map((bid) => {
            const interestedCount = bid.participations.filter((p) => p.status === 'interested').length;
            const unansweredCount = bid.questions.filter((q) => !q.answerText).length;
            const myPart = !isManager && currentVendor ? getParticipation(bid, currentVendor.id) : null;

            return (
              <a
                key={bid.id}
                className="wb-card wb-stack"
                href={routeHash({ page: 'bid', bidId: bid.id, tab: 'requirements' })}
              >
                <div className="wb-row wb-between">
                  <div className="wb-row">
                    <strong className="wb-muted">{bid.refCode}</strong>
                    <Pill tone={statusTone(bid.status)}>{statusLabel(bid.status)}</Pill>
                    {myPart && <ParticipationPill status={myPart.status} />}
                    {isManager && unansweredCount > 0 && (
                      <Pill tone="pending">
                        {unansweredCount} {unansweredCount === 1 ? 'question needs' : 'questions need'} a response
                      </Pill>
                    )}
                  </div>
                  <span>
                    <span className="wb-muted">Due</span> <strong>{formatDate(bid.dueAt)}</strong>
                  </span>
                </div>
                <h2>{bid.title}</h2>
                <p className="wb-muted">{bid.summary}</p>
                <div className="wb-links wb-muted wb-small">
                  <span>{plural(bid.requirements.length, 'requirement')}</span>
                  <span>{plural(interestedCount, 'participating vendor')}</span>
                  <span>{plural(bid.questions.length, 'question')}</span>
                  <span>{plural(bid.announcements.length, 'addendum', 'addenda')}</span>
                  <span>Q&amp;A cutoff {formatDate(bid.qaCutoffAt)}</span>
                </div>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
