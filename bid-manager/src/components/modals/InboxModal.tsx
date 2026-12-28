import { useMemo, useState } from 'react';
import { useApp } from '../../state/AppContext';
import { Button } from '../ui/Button';
import { Choices } from '../ui/Choices';
import { EmailPackage } from '../ui/EmailPackage';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';

export function InboxModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { snapshot, currentUser, navigate } = useApp();
  const [filterMode, setFilterMode] = useState<'all' | 'mine'>('all');

  const allEmails = useMemo(() => snapshot?.inbox ?? [], [snapshot]);
  const myEmails = useMemo(() => {
    if (!currentUser) return [];
    const target = currentUser.email.toLowerCase();
    return allEmails.filter((email) => email.to.some((addr) => addr.toLowerCase() === target));
  }, [allEmails, currentUser]);

  const displayed = filterMode === 'mine' && currentUser ? myEmails : allEmails;

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title="Simulated Email Inbox"
      subtitle="Outbox & recipient verification log for magic sign-in codes, invitations, Q&A notices, and addenda."
      footer={
        <Button type="button" variant="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="wb-stack">
        <Choices
          label="Filter emails"
          value={filterMode}
          onChange={setFilterMode}
          items={[
            { id: 'all', label: 'All System Emails', count: allEmails.length },
            ...(currentUser
              ? [{ id: 'mine' as const, label: `For ${currentUser.email}`, count: myEmails.length }]
              : [])
          ]}
        />

        {displayed.length === 0 ? (
          <EmptyState
            title="No matching messages"
            description="Messages dispatched during sign-in, Q&A responses, invitations, or addenda appear here."
          />
        ) : (
          <div className="wb-stack">
            {displayed.map((email) => {
              const targetTab =
                email.kind === 'qa_response'
                  ? 'qa'
                  : email.kind === 'announcement'
                    ? 'announcements'
                    : 'requirements';

              return (
                <div key={email.id} className="wb-stack">
                  <EmailPackage email={email} />
                  {email.bidId && (
                    <div className="wb-row">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          navigate({ page: 'bid', bidId: email.bidId as string, tab: targetTab });
                          onClose();
                        }}
                      >
                        Open {email.bidRef ?? 'Bid'}
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
