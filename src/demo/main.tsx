import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Demo } from './Demo';
import { setLocaleMessagesOverride } from '../popup/i18n';
import '../popup/popup.css';
import './demo.css';

type DemoLocale = 'en' | 'ja';

async function startDemo(): Promise<void> {
  const root = document.getElementById('root');
  if (!root) throw new Error('Demo root element was not found');

  const locale: DemoLocale = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'ja';
  const response = await fetch(chrome.runtime.getURL(`_locales/${locale}/messages.json`));
  if (!response.ok) throw new Error(`Could not load ${locale} locale messages`);
  setLocaleMessagesOverride(await response.json());
  document.documentElement.lang = locale;
  createRoot(root).render(
    <StrictMode>
      <Demo locale={locale} />
    </StrictMode>,
  );
}

void startDemo().catch((error: unknown) => {
  console.error('Could not render the extension demo', error);
  const root = document.getElementById('root');
  if (root) root.textContent = 'Could not load the demo preview. Check the browser console for details.';
});
