import { useApp } from '../state/AppContext';
import { formatDate, formatDateTime, statusLabel, statusTone } from '../utils/format';
import { Button } from '../components/ui/Button';
import { Callout } from '../components/ui/Callout';
import { EmptyState } from '../components/ui/EmptyState';
import { Pill } from '../components/ui/Pill';

export function MyVendorTeamView() {
  const {
    snapshot,
    navigate,
    openModal,
    currentUser,
    currentVendor,
    getVendorUsers,
    getVendorParticipations
  } = useApp();

  if (!snapshot) return null;

  if (!currentUser) {
    return (
      <EmptyState
        title="Sign in to view your vendor team"
        description="Sign in with your email address to see teammates linked to your vendor organization."
        action={
          <Button variant="primary" size="sm" onClick={() => openModal({ type: 'auth' })}>
            Sign in with your email
          </Button>
        }
      />
    );
  }

  if (!currentVendor) {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">My Vendor Team</h1>
          <p className="mt-1 text-sm text-[var(--mute)]">
            Manage and inspect team members sharing solicitation access under your vendor account.
          </p>
        </div>

        <Callout
          tone="warning"
          title="No vendor organization assigned yet"
          actions={
            <Button variant="primary" size="sm" onClick={() => navigate({ page: 'bids' })}>
              Browse Open Bids
            </Button>
          }
        >
          Click <strong>Participate</strong> inside any open solicitation to register your vendor organization name, or
          ask the Bid Manager administrator to associate your email ({currentUser.email}) with an existing vendor.
        </Callout>
      </div>
    );
  }

  const teamUsers = getVendorUsers(currentVendor.id);
  const participations = getVendorParticipations(currentVendor.id).filter(({ bid }) => bid.status !== 'draft');

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">{currentVendor.name}</h1>
          <Pill tone="info">
            {teamUsers.length} team {teamUsers.length === 1 ? 'member' : 'members'}
          </Pill>
        </div>
        <p className="mt-1 text-sm text-[var(--mute)]">
          All associated user emails under {currentVendor.name} share bid participation, Q&amp;A visibility, and receive
          official Town addenda packages.
        </p>
      </div>

      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="text-base font-semibold text-[var(--ink)]">Associated Team Emails</h2>
        <div className="mt-3 divide-y divide-[var(--border)]">
          {teamUsers.map((member) => (
            <div key={member.id} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-1 last:pb-1">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-[var(--ink)]">{member.email}</span>
                  {member.id === currentUser.id && <Pill tone="info">You</Pill>}
                  <Pill tone={member.verifiedAt ? 'open' : 'pending'}>
                    {member.verifiedAt ? 'Verified' : 'Invited'}
                  </Pill>
                </div>
                <p className="mt-0.5 text-xs text-[var(--mute)]">
                  {member.name || 'No display name'} · Added {formatDateTime(member.createdAt)}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[var(--ink)]">Solicitation Participation</h2>
        {participations.length === 0 ? (
          <EmptyState
            title="No solicitations associated yet"
            description="Browse open solicitations and click Participate to join Q&A and receive addenda."
            action={
              <Button variant="primary" size="sm" onClick={() => navigate({ page: 'bids' })}>
                View Bids
              </Button>
            }
          />
        ) : (
          <div className="space-y-2.5">
            {participations.map(({ bid, participation }) => (
              <div
                key={bid.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[var(--mute)]">{bid.refCode}</span>
                    <Pill tone={statusTone(bid.status)}>{statusLabel(bid.status)}</Pill>
                    <Pill
                      tone={
                        participation.status === 'interested'
                          ? 'open'
                          : participation.status === 'invited'
                            ? 'info'
                            : 'closed'
                      }
                    >
                      {participation.status === 'interested'
                        ? 'Participating'
                        : participation.status === 'invited'
                          ? 'Invited'
                          : 'Withdrawn'}
                    </Pill>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-[var(--ink)]">{bid.title}</p>
                  <p className="mt-0.5 text-xs text-[var(--mute)]">Due {formatDate(bid.dueAt)}</p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate({ page: 'bid', bidId: bid.id, tab: 'requirements' })}
                >
                  Open Solicitation
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
