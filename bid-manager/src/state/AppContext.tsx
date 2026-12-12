import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { bidManagerApi, type BidManagerApi } from '../api';
import type {
  Bid,
  BidStatus,
  Participation,
  ParticipationStatus,
  PersonaRole,
  RecipientScope,
  User,
  Vendor,
  WorkspaceSnapshot
} from '../types/domain';
import type { CreateBidInput, SaveRequirementInput, SaveUserInput, SaveVendorInput } from '../api/client';

export type BidTab = 'requirements' | 'vendors' | 'qa' | 'announcements';

export type Route =
  | { page: 'bids' }
  | { page: 'bid'; bidId: string; tab: BidTab }
  | { page: 'vendors' }
  | { page: 'users' }
  | { page: 'team' };

export type ModalState =
  | null
  | { type: 'auth'; targetBidId?: string }
  | { type: 'participate'; bidId: string }
  | { type: 'new-bid' }
  | { type: 'req'; bidId: string; reqId?: string }
  | { type: 'invite'; bidId: string }
  | { type: 'announcement'; bidId: string }
  | { type: 'view-ann'; bidId: string; annId: string }
  | { type: 'user'; userId?: string; presetVendorId?: string }
  | { type: 'vendor'; vendorId?: string }
  | { type: 'vendor-bid'; vendorId: string }
  | { type: 'inbox' };

export interface ToastItem {
  id: string;
  message: string;
  tone?: 'default' | 'success';
}

function parseHash(): Route {
  let h = '';
  try {
    h = window.location.hash.replace(/^#/, '');
  } catch {
    return { page: 'bids' };
  }
  if (h.startsWith('bid/')) {
    const [, bidId = '', tab = 'requirements'] = h.split('/');
    const validTabs: BidTab[] = ['requirements', 'vendors', 'qa', 'announcements'];
    return {
      page: 'bid',
      bidId,
      tab: validTabs.includes(tab as BidTab) ? (tab as BidTab) : 'requirements'
    };
  }
  if (h === 'vendors') return { page: 'vendors' };
  if (h === 'users') return { page: 'users' };
  if (h === 'team') return { page: 'team' };
  return { page: 'bids' };
}

function routeToHash(r: Route): string {
  if (r.page === 'bid') return `#bid/${r.bidId}/${r.tab}`;
  return `#${r.page}`;
}

interface AppContextValue {
  api: BidManagerApi;
  snapshot: WorkspaceSnapshot | null;
  route: Route;
  navigate: (next: Route) => void;
  modal: ModalState;
  openModal: (next: ModalState) => void;
  closeModal: () => void;
  afterAuthBidId: string | null;
  clearAfterAuthBidId: () => void;
  toasts: ToastItem[];
  notify: (message: string, tone?: 'default' | 'success') => void;
  dismissToast: (id: string) => void;

  // Derived helpers
  isManager: boolean;
  currentUser: User | null;
  currentVendor: Vendor | null;
  getUser: (id: string | null | undefined) => User | null;
  getVendor: (id: string | null | undefined) => Vendor | null;
  getVendorUsers: (vendorId: string | null | undefined) => User[];
  getParticipation: (bid: Bid, vendorId: string | null | undefined) => Participation | null;
  getVendorParticipations: (vendorId: string) => Array<{ bid: Bid; participation: Participation }>;

  // Actions
  startParticipate: (bidId: string) => void;
  requestAuthCode: (email: string) => Promise<{ email: string; codeHint?: string }>;
  verifyAuthCode: (input: { email: string; code: string; name?: string; company?: string }) => Promise<void>;
  signOut: () => Promise<void>;
  createBid: (input: CreateBidInput) => Promise<void>;
  updateBidStatus: (bidId: string, status: BidStatus) => Promise<void>;
  saveRequirement: (bidId: string, input: SaveRequirementInput) => Promise<void>;
  deleteRequirement: (bidId: string, reqId: string) => Promise<void>;
  confirmParticipation: (bidId: string, input: { vendorName?: string; note?: string }) => Promise<void>;
  withdrawParticipation: (bidId: string) => Promise<void>;
  inviteVendorToBid: (
    bidId: string,
    input: { vendorId?: string; newVendorName?: string; emails: string[]; note?: string }
  ) => Promise<void>;
  updateParticipationStatus: (bidId: string, vendorId: string, status: ParticipationStatus) => Promise<void>;
  postQuestion: (bidId: string, questionText: string) => Promise<void>;
  postAnswer: (bidId: string, questionId: string, input: { answerText: string; notifyVendors: boolean }) => Promise<void>;
  sendAnnouncement: (
    bidId: string,
    input: { number: string; scope: RecipientScope; subject: string; body: string }
  ) => Promise<void>;
  saveUser: (input: SaveUserInput) => Promise<void>;
  assignUserVendor: (userId: string, vendorId: string | null) => Promise<void>;
  saveVendor: (input: SaveVendorInput) => Promise<void>;
  associateVendorToBid: (
    vendorId: string,
    input: { bidId: string; status: ParticipationStatus; note?: string; sendInviteEmail: boolean }
  ) => Promise<void>;
  devSwitchPersona: (persona: PersonaRole, activeUserId: string | null) => Promise<void>;
  openInbox: () => Promise<void>;
  resetDemoData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children, api = bidManagerApi }: { children: React.ReactNode; api?: BidManagerApi }) {
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [route, setRoute] = useState<Route>(() => parseHash());
  const [modal, setModal] = useState<ModalState>(null);
  const [afterAuthBidId, setAfterAuthBidId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    let mounted = true;
    api.bootstrap().then((data) => {
      if (mounted) setSnapshot(data);
    });
    return () => {
      mounted = false;
    };
  }, [api]);

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = useCallback((next: Route) => {
    setRoute(next);
    const hash = routeToHash(next);
    try {
      if (window.location.hash !== hash) {
        window.location.hash = hash;
      }
    } catch {
      // Ignore hash restrictions inside sandboxed preview iframes
    }
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((message: string, tone: 'default' | 'success' = 'default') => {
    const id = `toast-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const openModal = useCallback((next: ModalState) => {
    if (next?.type === 'auth' && !next.targetBidId) {
      setAfterAuthBidId(null);
    }
    setModal(next);
  }, []);

  const closeModal = useCallback(() => {
    setModal(null);
    setAfterAuthBidId(null);
  }, []);

  const clearAfterAuthBidId = useCallback(() => setAfterAuthBidId(null), []);

  const isManager = snapshot?.session.persona === 'manager';

  const currentUser = useMemo(() => {
    if (!snapshot || snapshot.session.persona === 'manager' || !snapshot.session.activeUserId) return null;
    return snapshot.users.find((u) => u.id === snapshot.session.activeUserId) ?? null;
  }, [snapshot]);

  const currentVendor = useMemo(() => {
    if (!snapshot || !currentUser?.vendorId) return null;
    return snapshot.vendors.find((v) => v.id === currentUser.vendorId) ?? null;
  }, [snapshot, currentUser]);

  const getUser = useCallback(
    (id: string | null | undefined) => {
      if (!snapshot || !id) return null;
      return snapshot.users.find((u) => u.id === id) ?? null;
    },
    [snapshot]
  );

  const getVendor = useCallback(
    (id: string | null | undefined) => {
      if (!snapshot || !id) return null;
      return snapshot.vendors.find((v) => v.id === id) ?? null;
    },
    [snapshot]
  );

  const getVendorUsers = useCallback(
    (vendorId: string | null | undefined) => {
      if (!snapshot || !vendorId) return [];
      return snapshot.users.filter((u) => u.vendorId === vendorId);
    },
    [snapshot]
  );

  const getParticipation = useCallback((bid: Bid, vendorId: string | null | undefined) => {
    if (!vendorId) return null;
    return bid.participations.find((p) => p.vendorId === vendorId) ?? null;
  }, []);

  const getVendorParticipations = useCallback(
    (vendorId: string) => {
      if (!snapshot) return [];
      const res: Array<{ bid: Bid; participation: Participation }> = [];
      for (const bid of snapshot.bids) {
        const p = bid.participations.find((item) => item.vendorId === vendorId);
        if (p) res.push({ bid, participation: p });
      }
      return res;
    },
    [snapshot]
  );

  const startParticipate = useCallback(
    (bidId: string) => {
      const bid = snapshot?.bids.find((b) => b.id === bidId);
      if (!bid || bid.status !== 'open') return;
      if (!currentUser) {
        setAfterAuthBidId(bidId);
        setModal({ type: 'auth', targetBidId: bidId });
      } else {
        setModal({ type: 'participate', bidId });
      }
    },
    [snapshot, currentUser]
  );

  const requestAuthCode = useCallback(
    async (email: string) => {
      const res = await api.requestAuthCode(email);
      setSnapshot(await api.bootstrap());
      notify(`Verification code sent to ${res.email}.`);
      return res;
    },
    [api, notify]
  );

  const verifyAuthCode = useCallback(
    async (input: { email: string; code: string; name?: string; company?: string }) => {
      const { user, vendor, snapshot: nextSnap } = await api.verifyAuthCode(input);
      setSnapshot(nextSnap);
      const nextBidId = afterAuthBidId;
      setAfterAuthBidId(null);

      if (nextBidId) {
        const targetBid = nextSnap.bids.find((b) => b.id === nextBidId);
        if (targetBid && targetBid.status === 'open') {
          const existingPart = vendor ? targetBid.participations.find((p) => p.vendorId === vendor.id) : null;
          if (existingPart?.status === 'interested') {
            setModal(null);
            notify(`Signed in as ${user.email} — ${vendor?.name} is participating in ${targetBid.refCode}.`, 'success');
            return;
          }
          setModal({ type: 'participate', bidId: targetBid.id });
          notify(`Signed in as ${user.email}. Confirm participation below.`, 'success');
          return;
        }
      }

      setModal(null);
      notify(`Signed in as ${user.email}.`, 'success');
    },
    [api, afterAuthBidId, notify]
  );

  const signOut = useCallback(async () => {
    const nextSnap = await api.signOut();
    setSnapshot(nextSnap);
    setModal(null);
    setAfterAuthBidId(null);
    navigate({ page: 'bids' });
    notify('Signed out.');
  }, [api, navigate, notify]);

  const createBid = useCallback(
    async (input: CreateBidInput) => {
      const { bidId, snapshot: nextSnap } = await api.createBid(input);
      setSnapshot(nextSnap);
      setModal(null);
      navigate({ page: 'bid', bidId, tab: 'requirements' });
      notify(`Created bid ${input.refCode}.`, 'success');
    },
    [api, navigate, notify]
  );

  const updateBidStatus = useCallback(
    async (bidId: string, status: BidStatus) => {
      const nextSnap = await api.updateBidStatus(bidId, status);
      setSnapshot(nextSnap);
      const ref = nextSnap.bids.find((b) => b.id === bidId)?.refCode ?? 'Bid';
      notify(`${ref} marked ${status}.`);
    },
    [api, notify]
  );

  const saveRequirement = useCallback(
    async (bidId: string, input: SaveRequirementInput) => {
      const nextSnap = await api.saveRequirement(bidId, input);
      setSnapshot(nextSnap);
      setModal(null);
      notify(input.id ? 'Requirement updated.' : 'Requirement added.', 'success');
    },
    [api, notify]
  );

  const deleteRequirement = useCallback(
    async (bidId: string, reqId: string) => {
      const nextSnap = await api.deleteRequirement(bidId, reqId);
      setSnapshot(nextSnap);
      notify('Requirement removed.');
    },
    [api, notify]
  );

  const confirmParticipation = useCallback(
    async (bidId: string, input: { vendorName?: string; note?: string }) => {
      const nextSnap = await api.participateInBid(bidId, input);
      setSnapshot(nextSnap);
      setModal(null);
      const ref = nextSnap.bids.find((b) => b.id === bidId)?.refCode ?? 'bid';
      notify(`You are now participating in ${ref}.`, 'success');
    },
    [api, notify]
  );

  const withdrawParticipation = useCallback(
    async (bidId: string) => {
      const nextSnap = await api.withdrawParticipation(bidId);
      setSnapshot(nextSnap);
      const ref = nextSnap.bids.find((b) => b.id === bidId)?.refCode ?? 'bid';
      notify(`Withdrew participation from ${ref}.`);
    },
    [api, notify]
  );

  const inviteVendorToBid = useCallback(
    async (bidId: string, input: { vendorId?: string; newVendorName?: string; emails: string[]; note?: string }) => {
      const res = await api.inviteVendorToBid(bidId, input);
      setSnapshot(res.snapshot);
      setModal(null);
      notify(`Invited ${res.vendorName} (${res.emailCount} team emails).`, 'success');
    },
    [api, notify]
  );

  const updateParticipationStatus = useCallback(
    async (bidId: string, vendorId: string, status: ParticipationStatus) => {
      const nextSnap = await api.updateParticipationStatus(bidId, vendorId, status);
      setSnapshot(nextSnap);
      notify(`Updated participation status to ${status}.`);
    },
    [api, notify]
  );

  const postQuestion = useCallback(
    async (bidId: string, questionText: string) => {
      const res = await api.postQuestion(bidId, questionText);
      setSnapshot(res.snapshot);
      notify(`Posted ${res.questionNumber} to the shared Q&A forum.`, 'success');
    },
    [api, notify]
  );

  const postAnswer = useCallback(
    async (bidId: string, questionId: string, input: { answerText: string; notifyVendors: boolean }) => {
      const nextSnap = await api.postAnswer(bidId, questionId, input);
      setSnapshot(nextSnap);
      notify('Official response posted.', 'success');
    },
    [api, notify]
  );

  const sendAnnouncement = useCallback(
    async (bidId: string, input: { number: string; scope: RecipientScope; subject: string; body: string }) => {
      const res = await api.sendAnnouncement(bidId, input);
      setSnapshot(res.snapshot);
      setModal(null);
      notify(`Packaged & sent ${input.number} to ${res.vendorCount} vendors (${res.emailCount} emails).`, 'success');
    },
    [api, notify]
  );

  const saveUser = useCallback(
    async (input: SaveUserInput) => {
      const res = await api.saveUser(input);
      setSnapshot(res.snapshot);
      setModal(null);
      notify(input.id ? `Updated user ${res.user.email}.` : `Added user ${res.user.email}.`, 'success');
    },
    [api, notify]
  );

  const assignUserVendor = useCallback(
    async (userId: string, vendorId: string | null) => {
      const nextSnap = await api.assignUserVendor(userId, vendorId);
      setSnapshot(nextSnap);
      const u = nextSnap.users.find((x) => x.id === userId);
      const v = nextSnap.vendors.find((x) => x.id === vendorId);
      notify(`${u?.email ?? 'User'} → ${v?.name ?? 'Unassigned'}.`);
    },
    [api, notify]
  );

  const saveVendor = useCallback(
    async (input: SaveVendorInput) => {
      const res = await api.saveVendor(input);
      setSnapshot(res.snapshot);
      setModal(null);
      notify(input.id ? `Updated ${res.vendor.name}.` : `Created vendor ${res.vendor.name}.`, 'success');
    },
    [api, notify]
  );

  const associateVendorToBid = useCallback(
    async (
      vendorId: string,
      input: { bidId: string; status: ParticipationStatus; note?: string; sendInviteEmail: boolean }
    ) => {
      const nextSnap = await api.associateVendorToBid(vendorId, input);
      setSnapshot(nextSnap);
      setModal(null);
      notify('Updated Vendor ↔ Bid association.', 'success');
    },
    [api, notify]
  );

  const devSwitchPersona = useCallback(
    async (persona: PersonaRole, activeUserId: string | null) => {
      const nextSnap = await api.devSwitchPersona(persona, activeUserId);
      setSnapshot(nextSnap);
      setModal(null);
      setAfterAuthBidId(null);
      if (persona !== 'manager' && (route.page === 'vendors' || route.page === 'users')) {
        navigate({ page: 'bids' });
      } else if (persona === 'manager' && route.page === 'team') {
        navigate({ page: 'bids' });
      } else if (persona === 'vendor' && !activeUserId && route.page === 'team') {
        navigate({ page: 'bids' });
      }
    },
    [api, navigate, route.page]
  );

  const openInbox = useCallback(async () => {
    const nextSnap = await api.markInboxRead();
    setSnapshot(nextSnap);
    setModal({ type: 'inbox' });
  }, [api]);

  const resetDemoData = useCallback(async () => {
    const nextSnap = await api.resetDemoData();
    setSnapshot(nextSnap);
    setModal(null);
    setAfterAuthBidId(null);
    navigate({ page: 'bids' });
    notify('Demo data reset.');
  }, [api, navigate, notify]);

  const value: AppContextValue = {
    api,
    snapshot,
    route,
    navigate,
    modal,
    openModal,
    closeModal,
    afterAuthBidId,
    clearAfterAuthBidId,
    toasts,
    notify,
    dismissToast,
    isManager: Boolean(isManager),
    currentUser,
    currentVendor,
    getUser,
    getVendor,
    getVendorUsers,
    getParticipation,
    getVendorParticipations,
    startParticipate,
    requestAuthCode,
    verifyAuthCode,
    signOut,
    createBid,
    updateBidStatus,
    saveRequirement,
    deleteRequirement,
    confirmParticipation,
    withdrawParticipation,
    inviteVendorToBid,
    updateParticipationStatus,
    postQuestion,
    postAnswer,
    sendAnnouncement,
    saveUser,
    assignUserVendor,
    saveVendor,
    associateVendorToBid,
    devSwitchPersona,
    openInbox,
    resetDemoData
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
