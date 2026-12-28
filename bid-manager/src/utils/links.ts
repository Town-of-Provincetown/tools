import type { Route } from '../state/AppContext';

/* The tool's own hash and its WoodBlock address use the same path. */
export function routePath(route: Route): string {
  if (route.page === 'bid') return `bid/${route.bidId}/${route.tab}`;
  return route.page === 'bids' ? 'home' : route.page;
}

export function routeHash(route: Route): string {
  return `#${routePath(route)}`;
}

/* People open Bid Manager in WoodBlock, so a shared link goes there. */
export function bidUrl(bidId: string): string {
  const stage = window.location.pathname.match(/^\/tools\/(staging|development)\//)?.[1];
  return `${window.location.origin}/woodblock/${stage ? `${stage}/` : ''}#/bid-manager/bid/${bidId}`;
}
