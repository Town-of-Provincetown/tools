# Provincetown Bid Manager

React and TypeScript tool for managing Town of Provincetown solicitations, vendor teams, Q&A forums, and packaged addenda announcements.

People open it in [WoodBlock](https://town-of-provincetown.github.io/woodblock/#/bid-manager). Its own address forwards there, and keeps the bid or section in the link. Every style comes from the [Design System](https://github.com/Town-of-Provincetown/design-system). This folder has no stylesheet. If a screen needs a part that does not exist, add the part there first.

## Quickstart

```bash
pnpm install
pnpm run dev
```

Open the local Vite URL printed in your terminal (defaults to `http://127.0.0.1:5173`). The development server reads the published Design System, so it needs a connection.

## Scripts

| Command | Description |
| --- | --- |
| `pnpm run dev` | Start Vite development server (`127.0.0.1:5173`) |
| `pnpm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `pnpm run test` | Run Vitest + React Testing Library suite |
| `pnpm run build` | Build production static bundle to `dist/` |
| `pnpm run preview` | Preview production bundle locally |

## Switching to Production API

By default, [`src/api/index.ts`](src/api/index.ts) instantiates `MockBidManagerApi` backed by `localStorage` (`ptown_bid_manager_prod_v1`) and shows **Preview with sample data** at the foot of the page. Use it to switch between Bid Manager, New Visitor and vendor users, open the Simulated Inbox, or reset the sample data.

To point the frontend at a live MongoDB serverless backend, set `VITE_API_BASE_URL` and configure `src/api/index.ts` to instantiate `HttpBidManagerApi`:

```bash
VITE_API_BASE_URL=https://api.example.gov pnpm run build
```
