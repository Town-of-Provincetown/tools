import type {
  Bid,
  BidStatus,
  ParticipationStatus,
  PersonaRole,
  RecipientScope,
  SimulatedEmail,
  User,
  Vendor,
  WorkspaceSnapshot
} from '../types/domain';
import { statusLabel, validateEmail } from '../utils/format';
import type {
  BidManagerApi,
  CreateBidInput,
  RequestCodeResult,
  SaveRequirementInput,
  SaveUserInput,
  SaveVendorInput,
  VerifyCodeInput
} from './client';
import { createInitialSnapshot, MANAGER_EMAIL } from './mockData';

const STORAGE_KEY = 'ptown_bid_manager_prod_v1';

interface PendingAuth {
  email: string;
  code: string;
  createdAt: string;
}

export class MockBidManagerApi implements BidManagerApi {
  private pendingAuth: PendingAuth | null = null;
  private memorySnapshot: WorkspaceSnapshot | null = null;

  private readSnapshot(): WorkspaceSnapshot {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as WorkspaceSnapshot;
        if (
          parsed &&
          parsed.session &&
          Array.isArray(parsed.bids) &&
          Array.isArray(parsed.vendors) &&
          Array.isArray(parsed.users)
        ) {
          this.memorySnapshot = structuredClone(parsed);
          return parsed;
        }
      }
    } catch {
      // Fall back to in-memory snapshot or clean seed
    }
    if (this.memorySnapshot) {
      return structuredClone(this.memorySnapshot);
    }
    const seed = createInitialSnapshot();
    this.writeSnapshot(seed);
    return seed;
  }

  private writeSnapshot(snapshot: WorkspaceSnapshot): WorkspaceSnapshot {
    this.memorySnapshot = structuredClone(snapshot);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore storage quota or sandbox restrictions; in-memory state stays active
    }
    return structuredClone(snapshot);
  }

  private cloneState(): WorkspaceSnapshot {
    return structuredClone(this.readSnapshot());
  }

  private getVendorEmails(state: WorkspaceSnapshot, vendorId: string): string[] {
    return state.users.filter((u) => u.vendorId === vendorId).map((u) => u.email);
  }

  private resolveTargetVendorsAndEmails(state: WorkspaceSnapshot, bid: Bid, scope: RecipientScope) {
    const parts = bid.participations.filter((p) =>
      scope === 'interested_and_invited' ? p.status === 'interested' || p.status === 'invited' : p.status === 'interested'
    );
    const vendorIds = parts.map((p) => p.vendorId);
    const emails: string[] = [];
    for (const vId of vendorIds) {
      for (const em of this.getVendorEmails(state, vId)) {
        if (!emails.includes(em)) emails.push(em);
      }
    }
    return { vendorIds, emails };
  }

  private pushEmail(state: WorkspaceSnapshot, msg: Omit<SimulatedEmail, 'id' | 'sentAt' | 'read'>) {
    state.inbox.unshift({
      ...msg,
      id: `mail-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      sentAt: new Date().toISOString(),
      read: false
    });
  }

  private upsertParticipation(
    bid: Bid,
    vendorId: string,
    status: ParticipationStatus,
    note?: string,
    byUserId?: string | null
  ) {
    const now = new Date().toISOString();
    const existing = bid.participations.find((p) => p.vendorId === vendorId);
    if (existing) {
      existing.status = status;
      if (note && note.trim()) existing.note = note.trim();
      if (status === 'interested' || status === 'withdrawn') existing.respondedAt = now;
      else if (status === 'invited' && !existing.invitedAt) existing.invitedAt = now;
      if (byUserId) existing.updatedByUserId = byUserId;
      return existing;
    }
    const created = {
      vendorId,
      status,
      note: note?.trim() ?? '',
      invitedAt: status === 'invited' ? now : null,
      respondedAt: status === 'interested' || status === 'withdrawn' ? now : null,
      updatedByUserId: byUserId ?? null
    };
    bid.participations.push(created);
    return created;
  }

  async bootstrap(): Promise<WorkspaceSnapshot> {
    return this.cloneState();
  }

  async requestAuthCode(email: string): Promise<RequestCodeResult> {
    const chk = validateEmail(email);
    if (!chk.ok) throw new Error(chk.error);

    const code = String(Math.floor(100000 + Math.random() * 900000));
    this.pendingAuth = { email: chk.email, code, createdAt: new Date().toISOString() };

    const state = this.cloneState();
    this.pushEmail(state, {
      kind: 'auth_code',
      from: 'Town of Provincetown Bid Manager <bids@provincetown-ma.gov>',
      to: [chk.email],
      subject: `Your Bid Manager sign-in code: ${code}`,
      body: `Use the 6-digit code below to verify your email address (${chk.email}) and access Town of Provincetown bids.`,
      code
    });
    this.writeSnapshot(state);

    return { email: chk.email, codeHint: code };
  }

  async verifyAuthCode(input: VerifyCodeInput): Promise<{ user: User; vendor: Vendor | null; snapshot: WorkspaceSnapshot }> {
    const entered = input.code.trim();
    if (!this.pendingAuth || entered !== this.pendingAuth.code || this.pendingAuth.email !== input.email.toLowerCase()) {
      throw new Error('Invalid code. Enter the 6-digit code sent to your email.');
    }

    const state = this.cloneState();
    const email = this.pendingAuth.email;
    const now = new Date().toISOString();
    const nameVal = input.name?.trim() ?? '';
    const companyVal = input.company?.trim() ?? '';

    let user = state.users.find((u) => u.email.toLowerCase() === email);
    const findOrCreateVendor = (name: string): Vendor => {
      const existingV = state.vendors.find((v) => v.name.trim().toLowerCase() === name.toLowerCase());
      if (existingV) return existingV;
      const createdV: Vendor = {
        id: `v-${Date.now()}`,
        name,
        notes: 'Created during vendor self-registration.',
        createdAt: now
      };
      state.vendors.push(createdV);
      return createdV;
    };

    if (!user) {
      let vendorId: string | null = null;
      if (companyVal) {
        vendorId = findOrCreateVendor(companyVal).id;
      }
      user = {
        id: `u-${Date.now()}`,
        email,
        name: nameVal,
        vendorId,
        verifiedAt: now,
        createdAt: now
      };
      state.users.push(user);
    } else {
      if (nameVal) user.name = nameVal;
      user.verifiedAt = user.verifiedAt || now;
      if (!user.vendorId && companyVal) {
        user.vendorId = findOrCreateVendor(companyVal).id;
      }
    }

    state.session = { persona: 'vendor', activeUserId: user.id };
    this.pendingAuth = null;
    const snapshot = this.writeSnapshot(state);
    const vendor = user.vendorId ? snapshot.vendors.find((v) => v.id === user.vendorId) ?? null : null;
    return { user, vendor, snapshot };
  }

  async signOut(): Promise<WorkspaceSnapshot> {
    const state = this.cloneState();
    state.session = { persona: 'vendor', activeUserId: null };
    return this.writeSnapshot(state);
  }

  async createBid(input: CreateBidInput): Promise<{ bidId: string; snapshot: WorkspaceSnapshot }> {
    const state = this.cloneState();
    const bidId = `bid-${Date.now()}`;
    const newBid: Bid = {
      id: bidId,
      refCode: input.refCode.trim(),
      title: input.title.trim(),
      summary: input.summary.trim(),
      status: input.status,
      qaCutoffAt: `${input.qaCutoffDate}T17:00:00Z`,
      dueAt: `${input.dueDate}T14:00:00Z`,
      createdAt: new Date().toISOString(),
      requirements: input.initialRequirements
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line, idx) => ({
          id: `req-${Date.now()}-${idx}`,
          code: `REQ-${String(idx + 1).padStart(2, '0')}`,
          title: line,
          category: 'Technical' as const,
          mandatory: true,
          description: line,
          docRef: ''
        })),
      participations: [],
      questions: [],
      announcements: []
    };
    state.bids.unshift(newBid);
    return { bidId, snapshot: this.writeSnapshot(state) };
  }

  async updateBidStatus(bidId: string, status: BidStatus): Promise<WorkspaceSnapshot> {
    const state = this.cloneState();
    const bid = state.bids.find((b) => b.id === bidId);
    if (!bid) throw new Error('Bid not found.');
    bid.status = status;
    return this.writeSnapshot(state);
  }

  async saveRequirement(bidId: string, input: SaveRequirementInput): Promise<WorkspaceSnapshot> {
    const state = this.cloneState();
    const bid = state.bids.find((b) => b.id === bidId);
    if (!bid) throw new Error('Bid not found.');
    const payload = {
      id: input.id || `req-${Date.now()}`,
      code: input.code.trim(),
      category: input.category,
      title: input.title.trim(),
      description: input.description.trim(),
      docRef: input.docRef.trim(),
      mandatory: input.mandatory
    };
    const idx = bid.requirements.findIndex((r) => r.id === payload.id);
    if (idx !== -1) bid.requirements[idx] = payload;
    else bid.requirements.push(payload);
    return this.writeSnapshot(state);
  }

  async deleteRequirement(bidId: string, reqId: string): Promise<WorkspaceSnapshot> {
    const state = this.cloneState();
    const bid = state.bids.find((b) => b.id === bidId);
    if (!bid) throw new Error('Bid not found.');
    bid.requirements = bid.requirements.filter((r) => r.id !== reqId);
    return this.writeSnapshot(state);
  }

  async participateInBid(bidId: string, input: { vendorName?: string; note?: string }): Promise<WorkspaceSnapshot> {
    const state = this.cloneState();
    const bid = state.bids.find((b) => b.id === bidId);
    const user = state.users.find((u) => u.id === state.session.activeUserId);
    if (!bid || !user) throw new Error('Sign in before participating.');
    if (bid.status !== 'open') throw new Error('This bid is not open for new participants.');

    const now = new Date().toISOString();
    let vendor = user.vendorId ? state.vendors.find((v) => v.id === user.vendorId) : undefined;
    if (!vendor) {
      const name = input.vendorName?.trim() ?? '';
      if (!name) throw new Error('Enter your Vendor / Company name.');
      vendor = state.vendors.find((v) => v.name.trim().toLowerCase() === name.toLowerCase());
      if (!vendor) {
        vendor = { id: `v-${Date.now()}`, name, notes: 'Created when participating.', createdAt: now };
        state.vendors.push(vendor);
      }
      user.vendorId = vendor.id;
    }

    this.upsertParticipation(bid, vendor.id, 'interested', input.note, user.id);

    this.pushEmail(state, {
      kind: 'interest_confirm',
      bidId: bid.id,
      bidRef: bid.refCode,
      bidTitle: bid.title,
      vendorCount: 1,
      from: 'Town of Provincetown Bid Manager <bids@provincetown-ma.gov>',
      to: this.getVendorEmails(state, vendor.id),
      subject: `[${bid.refCode}] Participation Confirmed — ${vendor.name}`,
      body: `${vendor.name} (confirmed by ${user.email}) is now registered as Participating in ${bid.refCode}. All associated team members share Q&A access and receive official addenda.`
    });

    return this.writeSnapshot(state);
  }

  async withdrawParticipation(bidId: string): Promise<WorkspaceSnapshot> {
    const state = this.cloneState();
    const bid = state.bids.find((b) => b.id === bidId);
    const user = state.users.find((u) => u.id === state.session.activeUserId);
    if (!bid || !user?.vendorId) throw new Error('Vendor participation not found.');
    this.upsertParticipation(bid, user.vendorId, 'withdrawn', undefined, user.id);
    return this.writeSnapshot(state);
  }

  async inviteVendorToBid(
    bidId: string,
    input: { vendorId?: string; newVendorName?: string; emails: string[]; note?: string }
  ): Promise<{ vendorName: string; emailCount: number; snapshot: WorkspaceSnapshot }> {
    const state = this.cloneState();
    const bid = state.bids.find((b) => b.id === bidId);
    if (!bid) throw new Error('Bid not found.');

    const cleanEmails: string[] = [];
    for (const raw of input.emails) {
      const chk = validateEmail(raw);
      if (!chk.ok) throw new Error(chk.error);
      if (!cleanEmails.includes(chk.email)) cleanEmails.push(chk.email);
    }

    if (!input.vendorId && cleanEmails.length === 0) {
      throw new Error('Select an existing vendor or enter at least one email address.');
    }

    const now = new Date().toISOString();
    let vendor = input.vendorId ? state.vendors.find((v) => v.id === input.vendorId) : undefined;
    if (!vendor) {
      const fallback = input.newVendorName?.trim() || cleanEmails[0].split('@')[1] || cleanEmails[0];
      vendor = state.vendors.find((v) => v.name.trim().toLowerCase() === fallback.toLowerCase());
      if (!vendor) {
        vendor = { id: `v-${Date.now()}`, name: fallback, notes: 'Created from bid invitation.', createdAt: now };
        state.vendors.push(vendor);
      }
    }

    for (const em of cleanEmails) {
      const existing = state.users.find((u) => u.email.toLowerCase() === em);
      if (!existing) {
        state.users.push({
          id: `u-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          email: em,
          name: '',
          vendorId: vendor.id,
          verifiedAt: null,
          createdAt: now
        });
      } else {
        existing.vendorId = vendor.id;
      }
    }

    this.upsertParticipation(bid, vendor.id, 'invited', input.note, null);
    const allEmails = this.getVendorEmails(state, vendor.id);

    if (allEmails.length > 0) {
      this.pushEmail(state, {
        kind: 'invite',
        bidId: bid.id,
        bidRef: bid.refCode,
        bidTitle: bid.title,
        vendorCount: 1,
        from: 'Town of Provincetown Bid Manager <bids@provincetown-ma.gov>',
        to: allEmails,
        subject: `[${bid.refCode}] Invitation to Bid: ${bid.title}`,
        body: `${vendor.name} has been invited by the Town of Provincetown to review requirements and participate in ${bid.refCode}.${input.note?.trim() ? `\n\nNote from Bid Manager: ${input.note.trim()}` : ''}`
      });
    }

    return { vendorName: vendor.name, emailCount: allEmails.length, snapshot: this.writeSnapshot(state) };
  }

  async updateParticipationStatus(
    bidId: string,
    vendorId: string,
    status: ParticipationStatus
  ): Promise<WorkspaceSnapshot> {
    const state = this.cloneState();
    const bid = state.bids.find((b) => b.id === bidId);
    if (!bid) throw new Error('Bid not found.');
    this.upsertParticipation(bid, vendorId, status);
    return this.writeSnapshot(state);
  }

  async postQuestion(bidId: string, questionText: string): Promise<{ questionNumber: string; snapshot: WorkspaceSnapshot }> {
    const state = this.cloneState();
    const bid = state.bids.find((b) => b.id === bidId);
    const user = state.users.find((u) => u.id === state.session.activeUserId);
    if (!bid || !user || !user.vendorId) throw new Error('Only participating vendors can post questions.');
    const text = questionText.trim();
    if (!text) throw new Error('Enter a question.');

    const qNum = `Q-${String(bid.questions.length + 1).padStart(2, '0')}`;
    bid.questions.push({
      id: `q-${Date.now()}`,
      number: qNum,
      userId: user.id,
      vendorId: user.vendorId,
      questionText: text,
      askedAt: new Date().toISOString(),
      answerText: null,
      answeredBy: null,
      answeredAt: null
    });

    return { questionNumber: qNum, snapshot: this.writeSnapshot(state) };
  }

  async postAnswer(
    bidId: string,
    questionId: string,
    input: { answerText: string; notifyVendors: boolean }
  ): Promise<WorkspaceSnapshot> {
    const state = this.cloneState();
    const bid = state.bids.find((b) => b.id === bidId);
    const q = bid?.questions.find((item) => item.id === questionId);
    if (!bid || !q) throw new Error('Question not found.');

    const ans = input.answerText.trim();
    if (!ans) throw new Error('Enter an official response.');

    q.answerText = ans;
    q.answeredBy = MANAGER_EMAIL;
    q.answeredAt = new Date().toISOString();

    if (input.notifyVendors) {
      const resolved = this.resolveTargetVendorsAndEmails(state, bid, 'interested');
      if (resolved.emails.length > 0) {
        this.pushEmail(state, {
          kind: 'qa_response',
          bidId: bid.id,
          bidRef: bid.refCode,
          bidTitle: bid.title,
          vendorCount: resolved.vendorIds.length,
          from: 'Town of Provincetown Bid Manager <bids@provincetown-ma.gov>',
          to: resolved.emails,
          subject: `[${bid.refCode}] Official Q&A Response Posted (${q.number})`,
          body: `Question (${q.number}):\n${q.questionText}\n\nOfficial Town Response:\n${ans}`
        });
      }
    }

    return this.writeSnapshot(state);
  }

  async sendAnnouncement(
    bidId: string,
    input: { number: string; scope: RecipientScope; subject: string; body: string }
  ): Promise<{ vendorCount: number; emailCount: number; snapshot: WorkspaceSnapshot }> {
    const state = this.cloneState();
    const bid = state.bids.find((b) => b.id === bidId);
    if (!bid) throw new Error('Bid not found.');

    const label = input.number.trim() || `Addendum #${bid.announcements.length + 1}`;
    const subject = input.subject.trim();
    const body = input.body.trim();
    const resolved = this.resolveTargetVendorsAndEmails(state, bid, input.scope);
    const sentAt = new Date().toISOString();

    bid.announcements.push({
      id: `ann-${Date.now()}`,
      number: label,
      subject,
      body,
      recipientScope: input.scope,
      vendorIds: [...resolved.vendorIds],
      recipients: [...resolved.emails],
      sentBy: MANAGER_EMAIL,
      sentAt
    });

    this.pushEmail(state, {
      kind: 'announcement',
      bidId: bid.id,
      bidRef: bid.refCode,
      bidTitle: bid.title,
      addendumNumber: label,
      vendorCount: resolved.vendorIds.length,
      from: 'Town of Provincetown Bid Manager <bids@provincetown-ma.gov>',
      to: resolved.emails,
      subject: `[${bid.refCode}] ${label} — ${subject}`,
      body
    });

    return {
      vendorCount: resolved.vendorIds.length,
      emailCount: resolved.emails.length,
      snapshot: this.writeSnapshot(state)
    };
  }

  async saveUser(input: SaveUserInput): Promise<{ user: User; snapshot: WorkspaceSnapshot }> {
    const state = this.cloneState();
    const chk = validateEmail(input.email);
    if (!chk.ok) throw new Error(chk.error);

    const dup = state.users.find((u) => u.email.toLowerCase() === chk.email && u.id !== input.id);
    if (dup) throw new Error(`Another user already uses ${chk.email}.`);

    const now = new Date().toISOString();
    let finalVendorId = input.vendorId || null;

    if (finalVendorId === '__new__') {
      const newName = input.newVendorName?.trim() ?? '';
      if (!newName) throw new Error('Enter a name for the new Vendor.');
      let existingV = state.vendors.find((v) => v.name.trim().toLowerCase() === newName.toLowerCase());
      if (!existingV) {
        existingV = { id: `v-${Date.now()}`, name: newName, notes: '', createdAt: now };
        state.vendors.push(existingV);
      }
      finalVendorId = existingV.id;
    }

    if (input.id) {
      const editU = state.users.find((u) => u.id === input.id);
      if (!editU) throw new Error('User not found.');
      const changed = editU.email !== chk.email;
      editU.email = chk.email;
      editU.name = input.name.trim();
      editU.vendorId = finalVendorId;
      if (input.resetVerification || (changed && !editU.verifiedAt)) {
        editU.verifiedAt = null;
      }
      return { user: editU, snapshot: this.writeSnapshot(state) };
    }

    const created: User = {
      id: `u-${Date.now()}`,
      email: chk.email,
      name: input.name.trim(),
      vendorId: finalVendorId,
      verifiedAt: null,
      createdAt: now
    };
    state.users.push(created);

    if (finalVendorId && input.bidId) {
      const targetBid = state.bids.find((b) => b.id === input.bidId);
      if (targetBid) {
        this.upsertParticipation(
          targetBid,
          finalVendorId,
          input.bidStatus ?? 'invited',
          'Associated via Users Control Panel'
        );
      }
    }

    return { user: created, snapshot: this.writeSnapshot(state) };
  }

  async assignUserVendor(userId: string, vendorId: string | null): Promise<WorkspaceSnapshot> {
    const state = this.cloneState();
    const u = state.users.find((usr) => usr.id === userId);
    if (!u) throw new Error('User not found.');
    u.vendorId = vendorId || null;
    return this.writeSnapshot(state);
  }

  async saveVendor(input: SaveVendorInput): Promise<{ vendor: Vendor; snapshot: WorkspaceSnapshot }> {
    const state = this.cloneState();
    const name = input.name.trim();
    if (!name) throw new Error('Vendor name is required.');
    const dup = state.vendors.find((v) => v.name.trim().toLowerCase() === name.toLowerCase() && v.id !== input.id);
    if (dup) throw new Error(`A vendor named "${name}" already exists.`);

    if (input.id) {
      const v = state.vendors.find((item) => item.id === input.id);
      if (!v) throw new Error('Vendor not found.');
      v.name = name;
      v.notes = input.notes.trim();
      return { vendor: v, snapshot: this.writeSnapshot(state) };
    }

    const created: Vendor = {
      id: `v-${Date.now()}`,
      name,
      notes: input.notes.trim(),
      createdAt: new Date().toISOString()
    };
    state.vendors.push(created);
    return { vendor: created, snapshot: this.writeSnapshot(state) };
  }

  async associateVendorToBid(
    vendorId: string,
    input: { bidId: string; status: ParticipationStatus; note?: string; sendInviteEmail: boolean }
  ): Promise<WorkspaceSnapshot> {
    const state = this.cloneState();
    const vendor = state.vendors.find((v) => v.id === vendorId);
    const bid = state.bids.find((b) => b.id === input.bidId);
    if (!vendor || !bid) throw new Error('Vendor or bid not found.');

    this.upsertParticipation(bid, vendor.id, input.status, input.note);
    const teamEmails = this.getVendorEmails(state, vendor.id);
    if (input.sendInviteEmail && teamEmails.length > 0) {
      this.pushEmail(state, {
        kind: 'invite',
        bidId: bid.id,
        bidRef: bid.refCode,
        bidTitle: bid.title,
        vendorCount: 1,
        from: 'Town of Provincetown Bid Manager <bids@provincetown-ma.gov>',
        to: teamEmails,
        subject: `[${bid.refCode}] Vendor Status (${statusLabel(input.status)}): ${bid.title}`,
        body: `${vendor.name} is registered on ${bid.refCode} with status ${statusLabel(input.status)}.${input.note?.trim() ? `\n\nNote: ${input.note.trim()}` : ''}`
      });
    }

    return this.writeSnapshot(state);
  }

  async devSwitchPersona(persona: PersonaRole, activeUserId: string | null): Promise<WorkspaceSnapshot> {
    const state = this.cloneState();
    state.session = { persona, activeUserId };
    return this.writeSnapshot(state);
  }

  async markInboxRead(): Promise<WorkspaceSnapshot> {
    const state = this.cloneState();
    for (const m of state.inbox) m.read = true;
    return this.writeSnapshot(state);
  }

  async resetDemoData(): Promise<WorkspaceSnapshot> {
    this.pendingAuth = null;
    return this.writeSnapshot(createInitialSnapshot());
  }
}
