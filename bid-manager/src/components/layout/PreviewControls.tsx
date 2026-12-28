import { useMemo } from 'react';
import { useApp } from '../../state/AppContext';
import { Button } from '../ui/Button';

/* Bid Manager has sample data only. This foot of the page says so, and lets a
   person see it as the Town or as a vendor. Remove it when the server is live. */
export function PreviewControls() {
  const { snapshot, getVendor, devSwitchPersona, openInbox, resetDemoData } = useApp();

  const sortedUsers = useMemo(() => {
    if (!snapshot) return [];
    return [...snapshot.users].sort((a, b) => a.email.localeCompare(b.email));
  }, [snapshot]);

  if (!snapshot) return null;

  const unreadCount = snapshot.inbox.filter((m) => !m.read).length;
  const selectValue =
    snapshot.session.persona === 'manager'
      ? 'manager'
      : snapshot.session.activeUserId
        ? `user:${snapshot.session.activeUserId}`
        : 'vendor:guest';

  const handlePersonaChange = async (value: string) => {
    if (value === 'manager') {
      await devSwitchPersona('manager', null);
    } else if (value === 'vendor:guest') {
      await devSwitchPersona('vendor', null);
    } else if (value.startsWith('user:')) {
      await devSwitchPersona('vendor', value.slice(5));
    }
  };

  return (
    <section className="wb-strip" aria-label="Preview controls">
      <p className="wb-muted">
        <strong>Preview with sample data.</strong> No email leaves this page.
      </p>
      <div className="wb-toolbar">
        <div className="wb-field">
          <label htmlFor="preview-view-as">View as</label>
          <select
            id="preview-view-as"
            value={selectValue}
            onChange={(e) => void handlePersonaChange(e.target.value)}
          >
            <option value="manager">Bid Manager (Admin)</option>
            <option value="vendor:guest">Vendor: New Visitor</option>
            {sortedUsers.map((user) => (
              <option key={user.id} value={`user:${user.id}`}>
                Vendor: {user.email} ({getVendor(user.vendorId)?.name ?? 'Unassigned'})
              </option>
            ))}
          </select>
        </div>
        <Button onClick={() => void openInbox()}>
          Simulated Inbox{unreadCount > 0 && ` (${unreadCount})`}
        </Button>
        <Button variant="ghost" onClick={() => void resetDemoData()}>
          Reset Demo Data
        </Button>
      </div>
    </section>
  );
}
