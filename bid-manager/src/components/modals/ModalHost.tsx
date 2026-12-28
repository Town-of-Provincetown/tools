import { useApp, type ModalState } from '../../state/AppContext';
import { AnnouncementModal } from './AnnouncementModal';
import { AuthModal } from './AuthModal';
import { InboxModal } from './InboxModal';
import { InviteVendorModal } from './InviteVendorModal';
import { NewBidModal } from './NewBidModal';
import { ParticipateModal } from './ParticipateModal';
import { RequirementModal } from './RequirementModal';
import { UserModal } from './UserModal';
import { VendorBidModal } from './VendorBidModal';
import { VendorModal } from './VendorModal';
import { ViewAnnouncementModal } from './ViewAnnouncementModal';

function modalIdentity(m: NonNullable<ModalState>): string {
  switch (m.type) {
    case 'auth':
      return `auth:${m.targetBidId ?? ''}`;
    case 'participate':
      return `participate:${m.bidId}`;
    case 'new-bid':
      return 'new-bid';
    case 'req':
      return `req:${m.bidId}:${m.reqId ?? 'new'}`;
    case 'invite':
      return `invite:${m.bidId}`;
    case 'announcement':
      return `announcement:${m.bidId}`;
    case 'view-ann':
      return `view-ann:${m.bidId}:${m.annId}`;
    case 'user':
      return `user:${m.userId ?? 'new'}:${m.presetVendorId ?? ''}`;
    case 'vendor':
      return `vendor:${m.vendorId ?? 'new'}`;
    case 'vendor-bid':
      return `vendor-bid:${m.vendorId}`;
    case 'inbox':
      return 'inbox';
  }
}

export function ModalHost() {
  const { modal, closeModal } = useApp();
  if (!modal) return null;

  const key = modalIdentity(modal);

  switch (modal.type) {
    case 'auth':
      return <AuthModal key={key} open targetBidId={modal.targetBidId} onClose={closeModal} />;
    case 'participate':
      return <ParticipateModal key={key} open bidId={modal.bidId} onClose={closeModal} />;
    case 'new-bid':
      return <NewBidModal key={key} open onClose={closeModal} />;
    case 'req':
      return <RequirementModal key={key} open bidId={modal.bidId} reqId={modal.reqId} onClose={closeModal} />;
    case 'invite':
      return <InviteVendorModal key={key} open bidId={modal.bidId} onClose={closeModal} />;
    case 'announcement':
      return <AnnouncementModal key={key} open bidId={modal.bidId} onClose={closeModal} />;
    case 'view-ann':
      return (
        <ViewAnnouncementModal
          key={key}
          open
          bidId={modal.bidId}
          annId={modal.annId}
          onClose={closeModal}
        />
      );
    case 'user':
      return (
        <UserModal
          key={key}
          open
          userId={modal.userId}
          presetVendorId={modal.presetVendorId}
          onClose={closeModal}
        />
      );
    case 'vendor':
      return <VendorModal key={key} open vendorId={modal.vendorId} onClose={closeModal} />;
    case 'vendor-bid':
      return <VendorBidModal key={key} open vendorId={modal.vendorId} onClose={closeModal} />;
    case 'inbox':
      return <InboxModal key={key} open onClose={closeModal} />;
  }
}
