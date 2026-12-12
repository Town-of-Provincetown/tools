import { HttpBidManagerApi, type BidManagerApi } from './client';
import { MockBidManagerApi } from './mockClient';

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;

export const bidManagerApi: BidManagerApi = apiBaseUrl
  ? new HttpBidManagerApi(apiBaseUrl)
  : new MockBidManagerApi();

export type { BidManagerApi };
