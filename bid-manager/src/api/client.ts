import type {
  BidStatus,
  ParticipationStatus,
  PersonaRole,
  RecipientScope,
  RequirementCategory,
  User,
  Vendor,
  WorkspaceSnapshot
} from '../types/domain';

export interface RequestCodeResult {
  email: string;
  /** Returned only by the mock adapter for local testing; omitted in production HTTP responses. */
  codeHint?: string;
}

export interface VerifyCodeInput {
  email: string;
  code: string;
  name?: string;
  company?: string;
}

export interface CreateBidInput {
  refCode: string;
  title: string;
  summary: string;
  status: BidStatus;
  qaCutoffDate: string;
  dueDate: string;
  initialRequirements: string[];
}

export interface SaveRequirementInput {
  id?: string;
  code: string;
  category: RequirementCategory;
  title: string;
  description: string;
  docRef: string;
  mandatory: boolean;
}

export interface SaveUserInput {
  id?: string;
  email: string;
  name: string;
  vendorId: string | null;
  newVendorName?: string;
  bidId?: string;
  bidStatus?: ParticipationStatus;
  resetVerification?: boolean;
}

export interface SaveVendorInput {
  id?: string;
  name: string;
  notes: string;
}

export interface BidManagerApi {
  bootstrap(): Promise<WorkspaceSnapshot>;
  requestAuthCode(email: string): Promise<RequestCodeResult>;
  verifyAuthCode(input: VerifyCodeInput): Promise<{ user: User; vendor: Vendor | null; snapshot: WorkspaceSnapshot }>;
  signOut(): Promise<WorkspaceSnapshot>;

  createBid(input: CreateBidInput): Promise<{ bidId: string; snapshot: WorkspaceSnapshot }>;
  updateBidStatus(bidId: string, status: BidStatus): Promise<WorkspaceSnapshot>;

  saveRequirement(bidId: string, input: SaveRequirementInput): Promise<WorkspaceSnapshot>;
  deleteRequirement(bidId: string, reqId: string): Promise<WorkspaceSnapshot>;

  participateInBid(bidId: string, input: { vendorName?: string; note?: string }): Promise<WorkspaceSnapshot>;
  withdrawParticipation(bidId: string): Promise<WorkspaceSnapshot>;
  inviteVendorToBid(
    bidId: string,
    input: { vendorId?: string; newVendorName?: string; emails: string[]; note?: string }
  ): Promise<{ vendorName: string; emailCount: number; snapshot: WorkspaceSnapshot }>;
  updateParticipationStatus(bidId: string, vendorId: string, status: ParticipationStatus): Promise<WorkspaceSnapshot>;

  postQuestion(bidId: string, questionText: string): Promise<{ questionNumber: string; snapshot: WorkspaceSnapshot }>;
  postAnswer(
    bidId: string,
    questionId: string,
    input: { answerText: string; notifyVendors: boolean }
  ): Promise<WorkspaceSnapshot>;

  sendAnnouncement(
    bidId: string,
    input: { number: string; scope: RecipientScope; subject: string; body: string }
  ): Promise<{ vendorCount: number; emailCount: number; snapshot: WorkspaceSnapshot }>;

  saveUser(input: SaveUserInput): Promise<{ user: User; snapshot: WorkspaceSnapshot }>;
  assignUserVendor(userId: string, vendorId: string | null): Promise<WorkspaceSnapshot>;
  saveVendor(input: SaveVendorInput): Promise<{ vendor: Vendor; snapshot: WorkspaceSnapshot }>;
  associateVendorToBid(
    vendorId: string,
    input: { bidId: string; status: ParticipationStatus; note?: string; sendInviteEmail: boolean }
  ): Promise<WorkspaceSnapshot>;

  devSwitchPersona(persona: PersonaRole, activeUserId: string | null): Promise<WorkspaceSnapshot>;
  markInboxRead(): Promise<WorkspaceSnapshot>;
  resetDemoData(): Promise<WorkspaceSnapshot>;
}

/**
 * Production HTTP adapter skeleton targeting a serverless JSON backend (e.g., MongoDB + serverless API).
 * Swap this into `src/api/index.ts` once backend endpoints are deployed.
 */
export class HttpBidManagerApi implements BidManagerApi {
  private readonly baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {})
      },
      ...init
    });
    if (!res.ok) {
      let message = `Request failed (${res.status})`;
      try {
        const body = (await res.json()) as { error?: string };
        if (body.error) message = body.error;
      } catch {
        // Use HTTP status fallback
      }
      throw new Error(message);
    }
    return (await res.json()) as T;
  }

  bootstrap() {
    return this.request<WorkspaceSnapshot>('/api/bootstrap');
  }
  requestAuthCode(email: string) {
    return this.request<RequestCodeResult>('/api/auth/request-code', {
      method: 'POST',
      body: JSON.stringify({ email })
    });
  }
  verifyAuthCode(input: VerifyCodeInput) {
    return this.request<{ user: User; vendor: Vendor | null; snapshot: WorkspaceSnapshot }>('/api/auth/verify-code', {
      method: 'POST',
      body: JSON.stringify(input)
    });
  }
  signOut() {
    return this.request<WorkspaceSnapshot>('/api/auth/sign-out', { method: 'POST' });
  }
  createBid(input: CreateBidInput) {
    return this.request<{ bidId: string; snapshot: WorkspaceSnapshot }>('/api/bids', {
      method: 'POST',
      body: JSON.stringify(input)
    });
  }
  updateBidStatus(bidId: string, status: BidStatus) {
    return this.request<WorkspaceSnapshot>(`/api/bids/${encodeURIComponent(bidId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  }
  saveRequirement(bidId: string, input: SaveRequirementInput) {
    return this.request<WorkspaceSnapshot>(`/api/bids/${encodeURIComponent(bidId)}/requirements`, {
      method: 'POST',
      body: JSON.stringify(input)
    });
  }
  deleteRequirement(bidId: string, reqId: string) {
    return this.request<WorkspaceSnapshot>(
      `/api/bids/${encodeURIComponent(bidId)}/requirements/${encodeURIComponent(reqId)}`,
      { method: 'DELETE' }
    );
  }
  participateInBid(bidId: string, input: { vendorName?: string; note?: string }) {
    return this.request<WorkspaceSnapshot>(`/api/bids/${encodeURIComponent(bidId)}/participate`, {
      method: 'POST',
      body: JSON.stringify(input)
    });
  }
  withdrawParticipation(bidId: string) {
    return this.request<WorkspaceSnapshot>(`/api/bids/${encodeURIComponent(bidId)}/withdraw`, { method: 'POST' });
  }
  inviteVendorToBid(bidId: string, input: { vendorId?: string; newVendorName?: string; emails: string[]; note?: string }) {
    return this.request<{ vendorName: string; emailCount: number; snapshot: WorkspaceSnapshot }>(
      `/api/bids/${encodeURIComponent(bidId)}/invite`,
      { method: 'POST', body: JSON.stringify(input) }
    );
  }
  updateParticipationStatus(bidId: string, vendorId: string, status: ParticipationStatus) {
    return this.request<WorkspaceSnapshot>(
      `/api/bids/${encodeURIComponent(bidId)}/vendors/${encodeURIComponent(vendorId)}`,
      { method: 'PATCH', body: JSON.stringify({ status }) }
    );
  }
  postQuestion(bidId: string, questionText: string) {
    return this.request<{ questionNumber: string; snapshot: WorkspaceSnapshot }>(
      `/api/bids/${encodeURIComponent(bidId)}/questions`,
      { method: 'POST', body: JSON.stringify({ questionText }) }
    );
  }
  postAnswer(bidId: string, questionId: string, input: { answerText: string; notifyVendors: boolean }) {
    return this.request<WorkspaceSnapshot>(
      `/api/bids/${encodeURIComponent(bidId)}/questions/${encodeURIComponent(questionId)}/answer`,
      { method: 'POST', body: JSON.stringify(input) }
    );
  }
  sendAnnouncement(bidId: string, input: { number: string; scope: RecipientScope; subject: string; body: string }) {
    return this.request<{ vendorCount: number; emailCount: number; snapshot: WorkspaceSnapshot }>(
      `/api/bids/${encodeURIComponent(bidId)}/announcements`,
      { method: 'POST', body: JSON.stringify(input) }
    );
  }
  saveUser(input: SaveUserInput) {
    return this.request<{ user: User; snapshot: WorkspaceSnapshot }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(input)
    });
  }
  assignUserVendor(userId: string, vendorId: string | null) {
    return this.request<WorkspaceSnapshot>(`/api/admin/users/${encodeURIComponent(userId)}/vendor`, {
      method: 'PATCH',
      body: JSON.stringify({ vendorId })
    });
  }
  saveVendor(input: SaveVendorInput) {
    return this.request<{ vendor: Vendor; snapshot: WorkspaceSnapshot }>('/api/admin/vendors', {
      method: 'POST',
      body: JSON.stringify(input)
    });
  }
  associateVendorToBid(
    vendorId: string,
    input: { bidId: string; status: ParticipationStatus; note?: string; sendInviteEmail: boolean }
  ) {
    return this.request<WorkspaceSnapshot>(`/api/admin/vendors/${encodeURIComponent(vendorId)}/bids`, {
      method: 'POST',
      body: JSON.stringify(input)
    });
  }
  async devSwitchPersona(): Promise<WorkspaceSnapshot> {
    throw new Error('Persona switching is disabled in production HTTP mode.');
  }
  async markInboxRead(): Promise<WorkspaceSnapshot> {
    return this.bootstrap();
  }
  async resetDemoData(): Promise<WorkspaceSnapshot> {
    throw new Error('Demo reset is disabled in production HTTP mode.');
  }
}
