import {
  BROWSER_LINK_CALLBACK, BROWSER_LINK_PAGE, BROWSER_LINK_VALUE,
  browserLinkChallenge, randomBrowserLinkValue,
} from '@web-authenticator/core/browserLink';
import { API_BASE_URL } from './config';
import { exchangeBrowserLinkCode, revokeToken } from './lib/api';
import { BROWSER_LINK_STATUS_KEY, GET_BROWSER_LINK_STATUS, START_BROWSER_LINK, type BrowserLinkStatus } from './lib/browserLink';
import { getSession, saveSession } from './lib/storage';

let linking = false;

async function setStatus(status?: BrowserLinkStatus): Promise<void> {
  if (status) await chrome.storage.session.set({ [BROWSER_LINK_STATUS_KEY]: status });
  else await chrome.storage.session.remove(BROWSER_LINK_STATUS_KEY);
}

async function getStatus(): Promise<BrowserLinkStatus | undefined> {
  if (linking) return 'pending';
  const stored = await chrome.storage.session.get(BROWSER_LINK_STATUS_KEY);
  // ワーカーの再起動後は、以前の連携処理は再開されない。
  return stored[BROWSER_LINK_STATUS_KEY] === 'failed' ? 'failed' : undefined;
}

async function linkInBrowser() {
  if (linking) return;
  linking = true;
  try {
    if (await getSession()) return;
    await setStatus('pending');
    const verifier = randomBrowserLinkValue();
    const state = randomBrowserLinkValue();
    const url = new URL(BROWSER_LINK_PAGE, API_BASE_URL);
    url.search = new URLSearchParams({
      extension_origin: chrome.runtime.getURL('').replace(/\/$/, ''),
      challenge: await browserLinkChallenge(verifier),
      state,
    }).toString();
    const redirect = chrome.identity.getRedirectURL(BROWSER_LINK_CALLBACK);
    const result = await chrome.identity.launchWebAuthFlow({ url: url.href, interactive: true });
    const callback = new URL(result ?? '');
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
    await setStatus();
  } catch {
    await setStatus('failed').catch(() => undefined);
  } finally {
    linking = false;
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return;
  if (message !== START_BROWSER_LINK && message !== GET_BROWSER_LINK_STATUS) return;
  const task = message === START_BROWSER_LINK ? linkInBrowser().then(getStatus) : getStatus();
  void task.then(sendResponse, () => sendResponse('failed'));
  return true;
});
