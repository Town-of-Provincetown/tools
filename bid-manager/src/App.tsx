import type { BidManagerApi } from './api/client';
import { AppHeader } from './components/layout/AppHeader';
import { DevDrawer } from './components/layout/DevDrawer';
import { ModalHost } from './components/modals/ModalHost';
import { ToastViewport } from './components/ui/ToastViewport';
import { AppProvider, useApp } from './state/AppContext';
import { BidDetailView } from './views/BidDetailView';
import { BidsIndexView } from './views/BidsIndexView';
import { MyVendorTeamView } from './views/MyVendorTeamView';
import { UsersControlPanelView } from './views/UsersControlPanelView';
import { VendorsControlPanelView } from './views/VendorsControlPanelView';

function AppShell() {
  const { snapshot, route, toasts, dismissToast } = useApp();

  if (!snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-sm text-[var(--mute)]">
        Loading Bid Manager...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      <AppHeader />
      <main className="mx-auto max-w-[1120px] px-4 py-6 pb-24 sm:px-6">
        {route.page === 'bids' && <BidsIndexView />}
        {route.page === 'bid' && <BidDetailView key={route.bidId} bidId={route.bidId} tab={route.tab} />}
        {route.page === 'vendors' && <VendorsControlPanelView />}
        {route.page === 'users' && <UsersControlPanelView />}
        {route.page === 'team' && <MyVendorTeamView />}
      </main>
      <ModalHost />
      <DevDrawer />
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </div>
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
