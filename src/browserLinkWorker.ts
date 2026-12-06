import {
  BROWSER_LINK_CALLBACK, BROWSER_LINK_PAGE, BROWSER_LINK_VALUE,
  browserLinkChallenge, randomBrowserLinkValue,
} from '@web-authenticator/core/browserLink';
import { API_BASE_URL } from './config';
import { exchangeBrowserLinkCode, revokeToken } from './lib/api';
import { BROWSER_LINK_STATUS_KEY, START_BROWSER_LINK, type BrowserLinkStatus } from './lib/browserLink';
import { deleteCachedKey, getSession, saveSession } from './lib/storage';

let linking = false;

async function setStatus(status?: BrowserLinkStatus): Promise<void> {
  if (status) await chrome.storage.session.set({ [BROWSER_LINK_STATUS_KEY]: status });
  else await chrome.storage.session.remove(BROWSER_LINK_STATUS_KEY);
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
      if (await getSession()) throw new Error('Already signed in');
      await deleteCachedKey();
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
  if (message !== START_BROWSER_LINK || sender.id !== chrome.runtime.id) return;
  void linkInBrowser().then(() => sendResponse(), () => sendResponse());
  return true;
});
