export type BidStatus = 'draft' | 'open' | 'closed';
export type ParticipationStatus = 'invited' | 'interested' | 'withdrawn';
export type RequirementCategory = 'Technical' | 'Compliance' | 'Schedule' | 'Pricing';
export type PersonaRole = 'manager' | 'vendor';
export type RecipientScope = 'interested' | 'interested_and_invited';

export interface User {
  id: string;
  email: string;
  name: string;
  vendorId: string | null;
  verifiedAt: string | null;
  createdAt: string;
}

export interface Vendor {
  id: string;
  name: string;
  notes: string;
  createdAt: string;
}

export interface Requirement {
  id: string;
  code: string;
  title: string;
  category: RequirementCategory;
  mandatory: boolean;
  description: string;
  docRef: string;
}

export interface Participation {
  vendorId: string;
  status: ParticipationStatus;
  note: string;
  invitedAt: string | null;
  respondedAt: string | null;
  updatedByUserId: string | null;
}

export interface Question {
  id: string;
  number: string;
  userId: string;
  vendorId: string;
  questionText: string;
  askedAt: string;
  answerText: string | null;
  answeredBy: string | null;
  answeredAt: string | null;
}

export interface Announcement {
  id: string;
  number: string;
  subject: string;
  body: string;
  recipientScope: RecipientScope;
  vendorIds: string[];
  recipients: string[];
  sentBy: string;
  sentAt: string;
}

export interface Bid {
  id: string;
  refCode: string;
  title: string;
  summary: string;
  status: BidStatus;
  qaCutoffAt: string;
  dueAt: string;
  createdAt: string;
  requirements: Requirement[];
  participations: Participation[];
  questions: Question[];
  announcements: Announcement[];
}

export interface SimulatedEmail {
  id: string;
  kind: 'auth_code' | 'invite' | 'interest_confirm' | 'qa_response' | 'announcement';
  bidId?: string;
  bidRef?: string;
  bidTitle?: string;
  addendumNumber?: string;
  vendorCount?: number;
  from: string;
  to: string[];
  subject: string;
  body: string;
  code?: string;
  sentAt: string;
  read: boolean;
}

export interface Session {
  persona: PersonaRole;
  activeUserId: string | null;
}

export interface WorkspaceSnapshot {
  session: Session;
  users: User[];
  vendors: Vendor[];
  bids: Bid[];
  inbox: SimulatedEmail[];
}
