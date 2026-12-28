import { MANAGER_EMAIL } from '../../api/mockData';
import { useApp } from '../../state/AppContext';
import { routeHash } from '../../utils/links';
import { Button } from '../ui/Button';

/* Who is signed in. WoodBlock's header holds the name and the sections. */
export function AccountBar() {
  const { isManager, currentUser, currentVendor, signOut } = useApp();

  if (!isManager && !currentUser) return null;

  return (
    <div className="wb-row wb-between" role="region" aria-label="Account">
      <p className="wb-muted wb-small">
        {isManager ? (
          <>
            <strong>Bid Manager (Admin)</strong> · {MANAGER_EMAIL}
          </>
        ) : (
          <>
            <strong>{currentVendor?.name ?? 'No vendor yet'}</strong> · {currentUser?.email}
          </>
        )}
      </p>
      {currentUser && (
        <div className="wb-row">
          <a className="wb-button" data-size="compact" href={routeHash({ page: 'team' })}>
            My Vendor Team
          </a>
          <Button variant="ghost" size="sm" onClick={() => void signOut()}>
            Sign Out
          </Button>
        </div>
      )}
    </div>
  );
}
