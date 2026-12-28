import type { BidManagerApi } from './api/client';
import { AccountBar } from './components/layout/AccountBar';
import { PreviewControls } from './components/layout/PreviewControls';
import { ModalHost } from './components/modals/ModalHost';
import { ToastViewport } from './components/ui/ToastViewport';
import { AppProvider, useApp } from './state/AppContext';
import { BidDetailView } from './views/BidDetailView';
import { BidsIndexView } from './views/BidsIndexView';
import { MyVendorTeamView } from './views/MyVendorTeamView';
import { UsersControlPanelView } from './views/UsersControlPanelView';
import { VendorsControlPanelView } from './views/VendorsControlPanelView';

function AppShell() {
  const { snapshot, route, toasts } = useApp();

  if (!snapshot) return <p className="wb-page wb-muted">Loading Bid Manager...</p>;

  return (
    <>
      <main className="wb-page">
        <AccountBar />
        {route.page === 'bids' && <BidsIndexView />}
        {route.page === 'bid' && <BidDetailView key={route.bidId} bidId={route.bidId} tab={route.tab} />}
        {route.page === 'vendors' && <VendorsControlPanelView />}
        {route.page === 'users' && <UsersControlPanelView />}
        {route.page === 'team' && <MyVendorTeamView />}
        <PreviewControls />
      </main>
      <ModalHost />
      <ToastViewport toasts={toasts} />
    </>
  );
}

export function BidManagerApp({ api }: { api?: BidManagerApi }) {
  return (
    <AppProvider api={api}>
      <AppShell />
    </AppProvider>
  );
}

export default BidManagerApp;
