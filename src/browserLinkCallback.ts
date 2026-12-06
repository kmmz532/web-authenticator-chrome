import { COMPLETE_BROWSER_LINK } from './lib/browserLink';
import { t } from './popup/i18n';

async function complete() {
  if (window.top !== window) return;
  document.documentElement.lang = chrome.i18n.getUILanguage();
  document.title = t('browserLink');
  const status = document.querySelector('#result');
  if (!status) return;
  status.textContent = t('processing');
  const url = window.location.href;
  window.history.replaceState(null, '', window.location.pathname);

  const connected = await chrome.runtime.sendMessage({ type: COMPLETE_BROWSER_LINK, url }).catch(() => false);
  status.textContent = t(connected === true ? 'browserLinkConnected' : 'browserLinkError');
}

void complete();
