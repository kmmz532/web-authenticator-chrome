import { API_ORIGIN } from '../config';

export const START_BROWSER_LINK = 'start-browser-link';
export const GET_BROWSER_LINK_STATUS = 'get-browser-link-status';
export const COMPLETE_BROWSER_LINK = 'complete-browser-link';
export const BROWSER_LINK_STATUS_KEY = `browserLinkStatus:${API_ORIGIN}`;
export const BROWSER_LINK_PENDING_KEY = `browserLinkPending:${API_ORIGIN}`;
export const BROWSER_LINK_PENDING_MS = 10 * 60 * 1000;
export type BrowserLinkStatus = 'pending' | 'failed';
