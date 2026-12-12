import { useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import type { BidStatus } from '../types/domain';
import { formatDate, statusLabel, statusTone } from '../utils/format';
import { Button } from '../components/ui/Button';
import { Callout } from '../components/ui/Callout';
import { EmptyState } from '../components/ui/EmptyState';
import { Pill } from '../components/ui/Pill';

type StatusFilter = 'all' | BidStatus;

export function BidsIndexView() {
  const {
    snapshot,
    navigate,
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

  const filterButtons: Array<{ id: StatusFilter; label: string; count: number }> = [
    { id: 'all', label: 'All Bids', count: counts.all },
    { id: 'open', label: 'Open', count: counts.open },
    ...(isManager ? [{ id: 'draft' as const, label: 'Draft', count: counts.draft }] : []),
    { id: 'closed', label: 'Closed', count: counts.closed }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">Solicitations &amp; Bids</h1>
          <p className="mt-1 text-sm text-[var(--mute)]">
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
          tone="info"
          title="Sign in with your email"
          actions={
            <Button variant="primary" size="sm" onClick={() => openModal({ type: 'auth' })}>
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter bids by status">
          {filterButtons.map((btn) => {
            const active = statusFilter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setStatusFilter(btn.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-ink)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--mute)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]'
                }`}
              >
                <span>{btn.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.25 text-[11px] font-semibold ${
                    active ? 'bg-white/20 text-white' : 'bg-[var(--surface-subtle)] text-[var(--mute)]'
                  }`}
                >
                  {btn.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="w-full sm:w-72">
          <input
            type="search"
            className="bm-input"
            placeholder="Search by ref code, title, or scope..."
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
                variant="secondary"
                size="sm"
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
        <div className="space-y-3">
          {filteredBids.map((bid) => {
            const interestedCount = bid.participations.filter((p) => p.status === 'interested').length;
            const unansweredCount = bid.questions.filter((q) => !q.answerText).length;
            const myPart = !isManager && currentVendor ? getParticipation(bid, currentVendor.id) : null;

            return (
              <button
                key={bid.id}
                type="button"
                onClick={() => navigate({ page: 'bid', bidId: bid.id, tab: 'requirements' })}
                className="group block w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 text-left transition-all hover:border-[var(--border-strong)] hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold uppercase tracking-wide text-[var(--mute)]">
                      {bid.refCode}
                    </span>
                    <Pill tone={statusTone(bid.status)}>{statusLabel(bid.status)}</Pill>
                    {myPart?.status === 'interested' && <Pill tone="open">Participating</Pill>}
                    {myPart?.status === 'invited' && <Pill tone="info">Invited</Pill>}
                    {myPart?.status === 'withdrawn' && <Pill tone="closed">Withdrawn</Pill>}
                  </div>
                  <div className="text-xs text-[var(--mute)]">
                    Due <span className="font-medium text-[var(--ink)]">{formatDate(bid.dueAt)}</span>
                  </div>
                </div>

                <h2 className="mt-2 text-base font-semibold text-[var(--ink)] group-hover:text-[var(--primary)]">
                  {bid.title}
                </h2>
                <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-[var(--mute)]">{bid.summary}</p>

                <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-[var(--border)] pt-3 text-xs text-[var(--mute)]">
                  <span>
                    <strong className="font-medium text-[var(--ink)]">{bid.requirements.length}</strong> requirements
                  </span>
                  <span>
                    <strong className="font-medium text-[var(--ink)]">{interestedCount}</strong> participating{' '}
                    {interestedCount === 1 ? 'vendor' : 'vendors'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span>
                      <strong className="font-medium text-[var(--ink)]">{bid.questions.length}</strong> Q&amp;A
                    </span>
                    {isManager && unansweredCount > 0 && (
                      <Pill tone="pending">{unansweredCount} needs response</Pill>
                    )}
                  </span>
                  <span>
                    <strong className="font-medium text-[var(--ink)]">{bid.announcements.length}</strong>{' '}
                    {bid.announcements.length === 1 ? 'addendum' : 'addenda'}
                  </span>
                  <span>Q&amp;A cutoff {formatDate(bid.qaCutoffAt)}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
