# Provincetown Bid Manager

Production React + TypeScript + Tailwind v4 frontend for managing Town of Provincetown solicitations, vendor teams, Q&A forums, and packaged addenda announcements.

## Quickstart

```bash
pnpm install
pnpm run dev
```

Open the local Vite URL printed in your terminal (defaults to `http://127.0.0.1:5173`).

## Scripts

| Command | Description |
| --- | --- |
| `pnpm run dev` | Start Vite development server (`127.0.0.1:5173`) |
| `pnpm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `pnpm run test` | Run Vitest + React Testing Library suite |
| `pnpm run build` | Build production static bundle to `dist/` |
| `pnpm run preview` | Preview production bundle locally |

## Switching to Production API

By default, [`src/api/index.ts`](src/api/index.ts) instantiates `MockBidManagerApi` backed by `localStorage` (`ptown_bid_manager_prod_v1`) and uses the discreet bottom-left **Dev** drawer to switch between Bid Manager, Unverified Visitor, and Vendor Team users and open the Simulated Inbox.

To point the frontend at a live MongoDB serverless backend, set `VITE_API_BASE_URL` and configure `src/api/index.ts` to instantiate `HttpBidManagerApi`:

```bash
VITE_API_BASE_URL=https://api.example.gov pnpm run build
```
