import {
  BROWSER_LINK_CALLBACK, BROWSER_LINK_PAGE, BROWSER_LINK_TAB_CALLBACK, BROWSER_LINK_TAB_DELIVERY,
  BROWSER_LINK_VALUE, browserLinkChallenge, isLoopbackBrowserLink, randomBrowserLinkValue,
} from '@web-authenticator/core/browserLink';
import { API_BASE_URL } from './config';
import { exchangeBrowserLinkCode, revokeToken } from './lib/api';
import {
  BROWSER_LINK_PENDING_KEY, BROWSER_LINK_PENDING_MS, BROWSER_LINK_STATUS_KEY,
  COMPLETE_BROWSER_LINK, GET_BROWSER_LINK_STATUS, START_BROWSER_LINK, type BrowserLinkStatus,
} from './lib/browserLink';
import { getSession, saveSession } from './lib/storage';

let linking = false;
const useTabDelivery = isLoopbackBrowserLink(new URL(API_BASE_URL));

interface PendingLink {
  verifier: string;
  state: string;
  expiresAt: number;
  tabId: number;
}

async function getPendingLink(): Promise<PendingLink | undefined> {
  const stored = await chrome.storage.session.get(BROWSER_LINK_PENDING_KEY);
  const pending = stored[BROWSER_LINK_PENDING_KEY] as PendingLink | undefined;
  if (!pending) return undefined;
  if (pending.expiresAt > Date.now() && await chrome.tabs.get(pending.tabId).catch(() => undefined)) return pending;
  await chrome.storage.session.remove(BROWSER_LINK_PENDING_KEY);
  await setStatus('failed');
  return undefined;
}

async function setStatus(status?: BrowserLinkStatus): Promise<void> {
  if (status) await chrome.storage.session.set({ [BROWSER_LINK_STATUS_KEY]: status });
  else await chrome.storage.session.remove(BROWSER_LINK_STATUS_KEY);
}

async function getStatus(): Promise<BrowserLinkStatus | undefined> {
  if (linking) return 'pending';
  if (useTabDelivery && await getPendingLink()) return 'pending';
  const stored = await chrome.storage.session.get(BROWSER_LINK_STATUS_KEY);
  // ワーカーの再起動後は、以前の連携処理は再開されない。
  return stored[BROWSER_LINK_STATUS_KEY] === 'failed' ? 'failed' : undefined;
}

async function finishLink(result: string, redirect: string, state: string, verifier: string) {
  const callback = new URL(result);
  const params = new URLSearchParams(callback.hash.slice(1));
  callback.hash = '';
  const code = params.get('code');
  if (callback.href !== redirect || params.get('state') !== state || !code || !BROWSER_LINK_VALUE.test(code)) {
    throw new Error('Invalid browser link callback');
  }
  const session = await exchangeBrowserLinkCode(code, verifier);
  try {
    await saveSession(session);
  } catch (error) {
    await revokeToken(session.token).catch(() => undefined);
    throw error;
  }
}

async function linkInBrowser() {
  if (linking) return;
  linking = true;
  try {
    if (await getSession()) return;
    if (useTabDelivery && await getPendingLink()) return;
    await setStatus('pending');
    const verifier = randomBrowserLinkValue();
    const state = randomBrowserLinkValue();
    const url = new URL(BROWSER_LINK_PAGE, API_BASE_URL);
    url.search = new URLSearchParams({
      extension_origin: chrome.runtime.getURL('').replace(/\/$/, ''),
      challenge: await browserLinkChallenge(verifier),
      state,
    }).toString();
    if (useTabDelivery) {
      url.searchParams.set('delivery', BROWSER_LINK_TAB_DELIVERY);
      const tab = await chrome.tabs.create({ url: url.href });
      if (tab.id === undefined) throw new Error('Browser link tab missing');
      const pending: PendingLink = { verifier, state, expiresAt: Date.now() + BROWSER_LINK_PENDING_MS, tabId: tab.id };
      await chrome.storage.session.set({ [BROWSER_LINK_PENDING_KEY]: pending });
      return;
    }
    const redirect = chrome.identity.getRedirectURL(BROWSER_LINK_CALLBACK);
    const result = await chrome.identity.launchWebAuthFlow({ url: url.href, interactive: true });
    if (!result) throw new Error('Browser link window closed');
    await finishLink(result, redirect, state, verifier);
    await setStatus();
  } catch {
    await setStatus('failed').catch(() => undefined);
  } finally {
    linking = false;
  }
}

async function completeTabLink(url: string, sender: chrome.runtime.MessageSender): Promise<boolean> {
  if (!useTabDelivery || linking || sender.frameId !== 0 || !sender.url) return false;
  const redirect = chrome.runtime.getURL(BROWSER_LINK_TAB_CALLBACK);
  const senderUrl = new URL(sender.url);
  senderUrl.hash = '';
  if (senderUrl.href !== redirect) return false;

  linking = true;
  try {
    const pending = await getPendingLink();
    if (!pending || sender.tab?.id !== pending.tabId) return false;
    await chrome.storage.session.remove(BROWSER_LINK_PENDING_KEY);
    await finishLink(url, redirect, pending.state, pending.verifier);
    await setStatus();
    return true;
  } catch {
    await setStatus('failed').catch(() => undefined);
    return false;
  } finally {
    linking = false;
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return;
  if (message?.type === COMPLETE_BROWSER_LINK && typeof message.url === 'string') {
    void completeTabLink(message.url, sender).then(sendResponse, () => sendResponse(false));
    return true;
  }
  if (message !== START_BROWSER_LINK && message !== GET_BROWSER_LINK_STATUS) return;
  const task = message === START_BROWSER_LINK ? linkInBrowser().then(getStatus) : getStatus();
  void task.then(sendResponse, () => sendResponse('failed'));
  return true;
});
