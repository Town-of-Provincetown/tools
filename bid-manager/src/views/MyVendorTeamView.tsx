import { useApp } from '../state/AppContext';
import { formatDate, formatDateTime, statusLabel, statusTone } from '../utils/format';
import { routeHash } from '../utils/links';
import { Button } from '../components/ui/Button';
import { Callout } from '../components/ui/Callout';
import { EmptyState } from '../components/ui/EmptyState';
import { ParticipationPill, Pill, VerifiedPill } from '../components/ui/Pill';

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
          <Button variant="primary" onClick={() => openModal({ type: 'auth' })}>
            Sign in with your email
          </Button>
        }
      />
    );
  }

  if (!currentVendor) {
    return (
      <div className="wb-stack" data-gap="wide">
        <div className="wb-heading">
          <div>
            <h1>My Vendor Team</h1>
            <p>Manage and inspect team members sharing solicitation access under your vendor account.</p>
          </div>
        </div>

        <Callout
          tone="warning"
          title="No vendor organization assigned yet"
          actions={
            <Button variant="primary" onClick={() => navigate({ page: 'bids' })}>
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
    <div className="wb-stack" data-gap="wide">
      <div className="wb-heading">
        <div>
          <h1>{currentVendor.name}</h1>
          <p>
            All associated user emails under {currentVendor.name} share bid participation, Q&amp;A visibility, and
            receive official Town addenda packages.
          </p>
        </div>
      </div>

      <section>
        <h2>Team Emails ({teamUsers.length})</h2>
        <div className="wb-rows">
          {teamUsers.map((member) => (
            <div key={member.id}>
              <div className="wb-row">
                <strong>{member.email}</strong>
                {member.id === currentUser.id && <span className="wb-muted">You</span>}
                <VerifiedPill at={member.verifiedAt} />
              </div>
              <p className="wb-muted wb-small">
                {member.name || 'No display name'} · Added {formatDateTime(member.createdAt)}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="wb-stack">
        <h2>Solicitation Participation</h2>
        {participations.length === 0 ? (
          <EmptyState
            title="No solicitations associated yet"
            description="Browse open solicitations and click Participate to join Q&A and receive addenda."
            action={
              <Button variant="primary" onClick={() => navigate({ page: 'bids' })}>
                View Bids
              </Button>
            }
          />
        ) : (
          participations.map(({ bid, participation }) => (
            <a
              key={bid.id}
              className="wb-card wb-stack"
              href={routeHash({ page: 'bid', bidId: bid.id, tab: 'requirements' })}
            >
              <div className="wb-row">
                <strong className="wb-muted">{bid.refCode}</strong>
                <Pill tone={statusTone(bid.status)}>{statusLabel(bid.status)}</Pill>
                <ParticipationPill status={participation.status} />
              </div>
              <h3>{bid.title}</h3>
              <p className="wb-muted">Due {formatDate(bid.dueAt)}</p>
            </a>
          ))
        )}
      </section>
    </div>
  );
}
