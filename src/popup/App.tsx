import { useCallback, useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '../config';
import type { SecretEntry } from '@web-authenticator/core/types';
import { isOriginNotAllowed } from '../lib/api';
import { getSession, SESSION_KEY, type ExtensionSession } from '../lib/storage';
import { BROWSER_LINK_STATUS_KEY, START_BROWSER_LINK, type BrowserLinkStatus } from '../lib/browserLink';
import { hasVault, lock, login, logout, refresh, unlock, unlockWithCachedKey, type UnlockedVault } from '../lib/vault';
import type { CodeSection } from './CodeList';
import { UnlockedCodes } from './UnlockedCodes';
import { LoginForm } from './LoginForm';
import { t } from './i18n';
import { isThemeMode } from '@web-authenticator/core/themeTokens';
import { getInitialTheme, getThemeStyle, saveTheme, themeLabels } from './theme';

type View =
  | { kind: 'loading' }
  | { kind: 'login'; error: string | null }
  | { kind: 'locked'; email: string; error: string | null }
  | { kind: 'unlocked'; vault: UnlockedVault };

/** 個人Vaultと共有Vaultを、表示用のセクションに変換する */
function toSections(vault: UnlockedVault): CodeSection[] {
  return [
    { id: 'personal', title: null, secrets: vault.secrets },
    ...vault.shared.map((s) => ({ id: s.id, title: s.name || t('sharedVaultUntitled'), secrets: s.secrets })),
  ];
}

export const App = () => {
  const [theme, setTheme] = useState(getInitialTheme);
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [vaultMissing, setVaultMissing] = useState(false);
  const [linkStatus, setLinkStatus] = useState<BrowserLinkStatus>();
  const syncGeneration = useRef(0);

  useEffect(() => {
    if (view.kind !== 'unlocked') return;
    let current = true;
    void hasVault().then((exists) => {
      if (current) setVaultMissing(!exists);
    }).catch(() => undefined);
    return () => { current = false; };
  }, [view]);

  const showUnlocked = useCallback(async (vault: UnlockedVault) => {
    const generation = ++syncGeneration.current;
    setView({ kind: 'unlocked', vault });
    setSyncError(null);
    try {
      const refreshed = await refresh(vault.key);
      if (generation === syncGeneration.current) setView({ kind: 'unlocked', vault: refreshed });
    } catch (err) {
      if (generation !== syncGeneration.current) return;
      if (err instanceof Error && err.message === 'session_expired') {
        setView({ kind: 'loading' });
        try {
          await logout();
          setView({ kind: 'login', error: t('errorSessionExpired') });
        } catch {
          setView({ kind: 'login', error: t('errorStorage') });
        }
      } else {
        setSyncError(t('errorSync'));
      }
    }
  }, []);

  useEffect(() => {
    let current = true;
    (async () => {
      const session = await getSession();
      if (!current) return;
      if (!session) {
        setView({ kind: 'login', error: null });
        return;
      }
      const cached = await unlockWithCachedKey();
      if (!current) return;
      if (cached) {
        await showUnlocked(cached);
      } else {
        setView({ kind: 'locked', email: session.email, error: null });
      }
    })().catch(() => {
      if (current) setView({ kind: 'login', error: t('errorStorage') });
    });
    return () => { current = false; };
  }, [showUnlocked]);

  useEffect(() => {
    let current = true;
    const onChanged: Parameters<typeof chrome.storage.onChanged.addListener>[0] = (changes, area) => {
      if (area === 'session' && changes[BROWSER_LINK_STATUS_KEY]) {
        setLinkStatus(changes[BROWSER_LINK_STATUS_KEY].newValue as BrowserLinkStatus | undefined);
      }
      if (area === 'local' && changes[SESSION_KEY]) {
        const session = changes[SESSION_KEY].newValue as ExtensionSession | undefined;
        if (session?.browserLinked) {
          setView((previous) => previous.kind === 'login'
            ? { kind: 'locked', email: session.email, error: null }
            : previous);
        }
      }
    };
    chrome.storage.onChanged.addListener(onChanged);
    void chrome.storage.session.get(BROWSER_LINK_STATUS_KEY).then((stored) => {
      if (current) setLinkStatus(stored[BROWSER_LINK_STATUS_KEY] as BrowserLinkStatus | undefined);
    }).catch(() => undefined);
    return () => {
      current = false;
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, []);

  const handleBrowserLink = async () => {
    setLinkStatus('pending');
    try {
      await chrome.runtime.sendMessage(START_BROWSER_LINK);
    } catch {
      setLinkStatus('failed');
    }
  };

  const handleLogin = async (email: string, password: string) => {
    setBusy(true);
    try {
      const result = await login(email, password);
      setView({ kind: 'unlocked', vault: result });
    } catch (err) {
      setView({ kind: 'login', error: isOriginNotAllowed(err) ? t('errorOriginNotAllowed', chrome.runtime.id) : t('errorLogin') });
    } finally {
      setBusy(false);
    }
  };

  const handleUnlock = async (_email: string, password: string) => {
    if (view.kind !== 'locked') return;
    setBusy(true);
    try {
      const result = await unlock(password);
      await showUnlocked(result);
    } catch {
      setView({ ...view, error: t('errorUnlock') });
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    if (view.kind !== 'unlocked') return;
    setBusy(true);
    await showUnlocked(view.vault);
    setBusy(false);
  };

  const handleLock = async () => {
    ++syncGeneration.current;
    setView({ kind: 'loading' });
    try {
      await lock();
      const session = await getSession();
      setView(session ? { kind: 'locked', email: session.email, error: null } : { kind: 'login', error: null });
    } catch {
      setView({ kind: 'login', error: t('errorStorage') });
    }
  };

  const handleEntriesSynced = (key: CryptoKey, secrets: SecretEntry[]) => {
    ++syncGeneration.current;
    setSyncError(null);
    setView((current) => current.kind === 'unlocked' && current.vault.key === key
      ? { kind: 'unlocked', vault: { ...current.vault, secrets } }
      : current);
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await logout();
      setView({ kind: 'login', error: null });
    } catch {
      if (view.kind === 'locked') setView({ ...view, error: t('errorStorage') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="popup" data-theme={theme} style={getThemeStyle(theme)}>
      <header className="header">
        <div className="brand">
          <img src="/icons/icon-48.png" width="28" height="28" alt="" />
          <h1>{t('extName')}</h1>
        </div>
        {view.kind === 'unlocked' && (
          <div className="actions">
            <button type="button" className="text" onClick={handleRefresh} disabled={busy}>
              {t('refresh')}
            </button>
            <button type="button" className="text" onClick={handleLock}>
              {t('lock')}
            </button>
          </div>
        )}
      </header>

      {view.kind === 'login' && (
        <LoginForm
          unlockOnly={false}
          error={view.error ?? (linkStatus === 'failed' ? t('browserLinkError') : null)}
          busy={busy || linkStatus === 'pending'}
          onSubmit={handleLogin}
          onBrowserLink={handleBrowserLink}
        />
      )}
      {view.kind === 'locked' && (
        <LoginForm unlockOnly email={view.email} error={view.error} busy={busy} onSubmit={handleUnlock} onLogout={handleLogout} />
      )}
      {view.kind === 'unlocked' && (
        <>
          {syncError && <p className="error">{syncError}</p>}
          <UnlockedCodes
            vaultKey={view.vault.key}
            sections={toSections(view.vault)}
            vaultMissing={vaultMissing}
            onEntriesSynced={handleEntriesSynced}
          />
        </>
      )}
      <footer className="popup-footer">
        <select aria-label={t('theme')} value={theme} onChange={(event) => {
          const mode = event.target.value;
          if (!isThemeMode(mode)) return;
          setTheme(mode);
          saveTheme(mode);
        }}>
          {Object.entries(themeLabels).map(([mode, label]) => <option key={mode} value={mode}>{t(label)}</option>)}
        </select>
        <a href={API_BASE_URL} target="_blank" rel="noopener noreferrer">{t('openWebApp')}</a>
      </footer>
    </main>
  );
};
