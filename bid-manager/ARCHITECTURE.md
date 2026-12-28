# Bid Manager — Architecture & Domain Model

## Overview

Bid Manager is a lightweight solicitation, vendor Q&A, and addendum distribution workspace built for the **Town of Provincetown** (`Town-of-Provincetown/tools`).

### Phase 1 Scope (Locked)
- Multi-bid solicitation management (`draft`, `open`, `closed`) with structured technical, compliance, schedule, and pricing requirements.
- Passwordless 6-digit email verification accepting any valid email address.
- Unified solicitation participation flow directly inside the Bid Title Box (`Participate`, `Participating` + `Withdraw`, or `Bid Closed`).
- Shared Q&A forum per bid with immediate visibility (`Awaiting Response`) and permanent asker `email · Vendor` attribution.
- Packaged addenda and announcement dispatch targeting vendor teams, archived on each solicitation.
- Admin **Users Control Panel** and **Vendors** directory for managing User emails, User → Vendor team links, and Vendor → Bid associations.
- **Out of scope for Phase 1:** Sealed pricing uploads, financial proposal scoring, and line-item evaluation workflows.

---

## Core Three-Object Domain Model (MongoDB Atlas Ready)

All permissions, Q&A visibility, and announcement mailings revolve around three collections:

1. **`users`**
   - `{ _id, email, name, vendorId, verifiedAt, createdAt }`
   - Identity is keyed on a stable `userId` (`_id`) so admins can change or reset a user's `email` in the Users Control Panel without breaking historical Q&A attribution.
   - Any valid email domain is accepted; no consumer-domain blocklist.

2. **`vendors`**
   - `{ _id, name, notes, createdAt }`
   - Multiple `users` (team emails) can reference the same `vendorId`. Every email linked to a vendor shares bid participation state, sees and posts in Q&A, and receives all addenda/announcements addressed to that vendor.

3. **`bids`**
   - `{ _id, refCode, title, summary, status, qaCutoffAt, dueAt, createdAt, requirements[], participations[], questions[], announcements[] }`
   - `participations`: `{ vendorId, status ('invited' | 'interested' | 'withdrawn'), note, invitedAt, respondedAt, updatedByUserId }`
   - `questions`: `{ id, number, userId, vendorId, questionText, askedAt, answerText, answeredBy, answeredAt }`
   - `announcements`: `{ id, number, subject, body, recipientScope, vendorIds[], recipients[], sentBy, sentAt }`

Supporting collections for production wiring:
- **`auth_challenges`**: short-lived hashed 6-digit login challenges (`{ email, codeHash, expiresAt }`).
- **`outbound_email_log`**: audit trail of magic codes, invitations, Q&A notifications, and addendum emails.

---

## Frontend Architecture

- **Stack:** React 19, TypeScript (strict), Vite 6 (`base: './'`).
- **Design:** `index.html` loads the published Design System kit. Components in `src/components/ui/` only name its `wb-` classes.
- **WoodBlock:** `kit/v1/tool.js` connects the page to the WoodBlock header. [`public/woodblock.json`](public/woodblock.json) lists the sections. [`src/utils/links.ts`](src/utils/links.ts) builds every address, such as `bid/<id>/qa`. `navigate` tells WoodBlock which screen is open, and WoodBlock owns the browser history.
- **Swappable API Boundary ([`src/api/client.ts`](src/api/client.ts)):**
  - Every UI state transition and mutation goes through the `BidManagerApi` interface.
  - **`MockBidManagerApi`** ([`src/api/mockClient.ts`](src/api/mockClient.ts)) provides a deterministic client-side simulation backed by `localStorage` (`ptown_bid_manager_prod_v1`) plus a Simulated Inbox for end-to-end testing without a live server.
  - **`HttpBidManagerApi`** ([`src/api/client.ts`](src/api/client.ts)) is scaffolded for wiring to serverless endpoints + MongoDB Atlas (`VITE_API_BASE_URL`).

---

## Target Serverless API Contract (`HttpBidManagerApi`)

| Method & Endpoint | Purpose |
| --- | --- |
| `GET /api/bootstrap` | Return current session, visible bids, vendors, users, and notifications |
| `POST /api/auth/request-code` | Generate and email 6-digit magic code |
| `POST /api/auth/verify` | Verify code, upsert user/vendor session cookie or token |
| `POST /api/auth/sign-out` | Clear active user session |
| `POST /api/bids` | Create solicitation + starter requirements (admin) |
| `PATCH /api/bids/:bidId` | Update solicitation status (`draft` / `open` / `closed`) |
| `POST /api/bids/:bidId/requirements` | Add or edit solicitation requirement |
| `DELETE /api/bids/:bidId/requirements/:reqId` | Remove requirement |
| `POST /api/bids/:bidId/participate` | Mark current user's vendor participating (creating vendor if unassigned) |
| `DELETE /api/bids/:bidId/participate` | Withdraw vendor participation |
| `POST /api/bids/:bidId/vendors` | Admin invite/add vendor and team emails to solicitation |
| `PATCH /api/bids/:bidId/vendors/:vendorId` | Admin update participation status |
| `POST /api/bids/:bidId/questions` | Post Q&A question (immediately visible with email + vendor attribution) |
| `POST /api/bids/:bidId/questions/:qId/answer` | Admin post or edit official response & email participating/invited contacts |
| `POST /api/bids/:bidId/announcements` | Admin package addendum & dispatch to targeted vendor team emails |
| `POST /api/users` / `PATCH /api/users/:userId` | Create or edit user email, vendor link, or verification status |
| `POST /api/vendors` / `PATCH /api/vendors/:vendorId` | Create or update vendor organization |
| `POST /api/vendors/:vendorId/bids` | Associate vendor with a bid and optional notification email |

---

## Static Deployment

Built assets emit to `dist/` with relative paths (`base: './'`). GitHub Pages serves them at `/tools/bid-manager/`, beside `/design-system/` and `/woodblock/`. They can be paired with stateless serverless functions or a lightweight Node/MongoDB API host.
