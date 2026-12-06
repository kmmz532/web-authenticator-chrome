import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ThemeProvider } from '@mui/material/styles';
import { Alert, Button, CssBaseline, IconButton, MenuItem, TextField, Tooltip, Typography } from '@mui/material';
import { LockOutlined, SyncOutlined } from '@web-authenticator/web/lib/materialIcons';
import { getTheme } from '@web-authenticator/web/lib/theme';
import { API_BASE_URL } from '../config';
import type { SecretEntry } from '@web-authenticator/core/types';
import { ApiConnectionError, isOriginNotAllowed } from '../lib/api';
import { getSession, SESSION_KEY, type ExtensionSession } from '../lib/storage';
import { BROWSER_LINK_STATUS_KEY, GET_BROWSER_LINK_STATUS, START_BROWSER_LINK, type BrowserLinkStatus } from '../lib/browserLink';
import { hasVault, lock, login, logout, refresh, SessionExpiredError, unlock, unlockWithCachedKey, type UnlockedVault } from '../lib/vault';
import type { CodeSection } from './CodeList';
import { UnlockedCodes } from './UnlockedCodes';
import { LoginForm } from './LoginForm';
import { PasskeyButton } from './PasskeyButton';
import { hasPasskey, openPasskeyWindow } from '../lib/passkey';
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
  const webTheme = useMemo(() => getTheme(theme), [theme]);
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [vaultMissing, setVaultMissing] = useState(false);
  const [linkStatus, setLinkStatus] = useState<BrowserLinkStatus>();
  const [passkeyRegistered, setPasskeyRegistered] = useState(false);
  const syncGeneration = useRef(0);
  const activeVaultKey = useRef<CryptoKey | null>(null);

  const expireSession = useCallback(async (token: string) => {
    activeVaultKey.current = null;
    setView({ kind: 'loading' });
    try {
      await logout(token);
      const session = await getSession();
      setView(session ? { kind: 'locked', email: session.email, error: null } : { kind: 'login', error: t('errorSessionExpired') });
    } catch {
      setView({ kind: 'login', error: t('errorStorage') });
    }
  }, []);

  const reloadPasskey = useCallback(() => {
    void hasPasskey().then(setPasskeyRegistered, () => setPasskeyRegistered(false));
  }, []);

  useEffect(() => {
    if (view.kind === 'locked' || view.kind === 'unlocked') reloadPasskey();
  }, [view.kind, reloadPasskey]);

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
    activeVaultKey.current = vault.key;
    setView({ kind: 'unlocked', vault });
    setSyncError(null);
    try {
      const refreshed = await refresh(vault.key);
      if (generation === syncGeneration.current) {
        setView({ kind: 'unlocked', vault: refreshed.vault });
        if (refreshed.sharedSyncFailed) setSyncError(t('errorSharedSync'));
      }
    } catch (err) {
      if (generation !== syncGeneration.current) return;
      if (err instanceof SessionExpiredError) {
        await expireSession(err.token);
      } else {
        setSyncError(err instanceof ApiConnectionError ? t('errorApiConnection', API_BASE_URL) : t('errorSync'));
      }
    }
  }, [expireSession]);

  useEffect(() => {
    let current = true;
    (async () => {
      const session = await getSession();
      if (!current) return;
      if (!session) {
        setView((previous) => previous.kind === 'loading' ? { kind: 'login', error: null } : previous);
        return;
      }
      if (session.tokenExpiresAt <= Date.now()) {
        await expireSession(session.token);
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
  }, [expireSession, showUnlocked]);

  useEffect(() => {
    let current = true;
    let statusChanged = false;
    const onChanged: Parameters<typeof chrome.storage.onChanged.addListener>[0] = (changes, area) => {
      if (area === 'session' && changes[BROWSER_LINK_STATUS_KEY]) {
        statusChanged = true;
        setLinkStatus(changes[BROWSER_LINK_STATUS_KEY].newValue as BrowserLinkStatus | undefined);
      }
      if (area === 'local' && changes[SESSION_KEY]) {
        const session = changes[SESSION_KEY].newValue as ExtensionSession | undefined;
        if (session?.browserLinked) {
          setView((previous) => previous.kind === 'login' || previous.kind === 'loading'
            ? { kind: 'locked', email: session.email, error: null }
            : previous);
        }
      }
    };
    chrome.storage.onChanged.addListener(onChanged);
    void chrome.runtime.sendMessage(GET_BROWSER_LINK_STATUS).then((status: BrowserLinkStatus | undefined) => {
      if (current && !statusChanged) setLinkStatus(status);
    }).catch(() => undefined);
    return () => {
      current = false;
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, []);

  const handleBrowserLink = async () => {
    setLinkStatus('pending');
    try {
      const status = await chrome.runtime.sendMessage(START_BROWSER_LINK) as BrowserLinkStatus | undefined;
      setLinkStatus(status);
    } catch {
      setLinkStatus('failed');
    }
  };

  const handleLogin = async (email: string, password: string) => {
    setBusy(true);
    try {
      const result = await login(email, password);
      activeVaultKey.current = result.key;
      setView({ kind: 'unlocked', vault: result });
    } catch (err) {
      setView((current) => current.kind === 'login'
        ? { kind: 'login', error: err instanceof ApiConnectionError
          ? t('errorApiConnection', API_BASE_URL)
          : isOriginNotAllowed(err) ? t('errorOriginNotAllowed', chrome.runtime.id) : t('errorLogin') }
        : current);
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
    } catch (error) {
      if (error instanceof SessionExpiredError) await expireSession(error.token);
      else setView({
        ...view,
        error: error instanceof ApiConnectionError ? t('errorApiConnection', API_BASE_URL) : t('errorUnlock'),
      });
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
    activeVaultKey.current = null;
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
    if (activeVaultKey.current !== key) return;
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

  const renderFooter = (action?: ReactNode) => (
    <footer className="popup-footer">
      <TextField select size="small" slotProps={{ select: {
        inputProps: { 'aria-label': t('theme') },
        MenuProps: { slotProps: { list: { dense: true } } },
      } }} sx={{ '& .MuiSelect-select': { py: 0.5, fontSize: 13 } }} value={theme} onChange={(event) => {
        const mode = event.target.value;
        if (!isThemeMode(mode)) return;
        setTheme(mode);
        saveTheme(mode);
      }}>
        {Object.entries(themeLabels).map(([mode, label]) => <MenuItem key={mode} value={mode} sx={{ fontSize: 13 }}>{t(label)}</MenuItem>)}
      </TextField>
      <div className="footer-actions">
        <Button href={API_BASE_URL} target="_blank" rel="noopener noreferrer" size="small" sx={{ px: 1, whiteSpace: 'nowrap' }}>
          {t('openWebApp')}
        </Button>
        {action}
      </div>
    </footer>
  );

  return (
    <ThemeProvider theme={webTheme}>
      <CssBaseline />
      <main className="popup" data-theme={theme} style={getThemeStyle(theme)}>
        <header className="header">
          <Typography component="h1" sx={{ fontSize: 16, fontWeight: 700 }}>{t('extName')}</Typography>
          {view.kind === 'unlocked' && (
            <div className="actions">
              <PasskeyButton registered={passkeyRegistered} onChange={reloadPasskey} />
              <Tooltip title={t('refresh')}>
                <span>
                  <IconButton size="small" onClick={handleRefresh} disabled={busy} aria-label={t('refresh')}
                    sx={{ color: 'text.secondary', '&:hover': { color: 'primary.main' } }}>
                    <SyncOutlined fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
              <Tooltip title={t('lock')}>
                <IconButton size="small" onClick={handleLock} aria-label={t('lock')}
                  sx={{ color: 'text.secondary', '&:hover': { color: 'primary.main' } }}>
                  <LockOutlined fontSize="small" />
                </IconButton>
              </Tooltip>
            </div>
          )}
        </header>

        {view.kind === 'login' && (
          <LoginForm
            unlockOnly={false}
            error={view.error ?? (linkStatus === 'failed' ? t('browserLinkError') : null)}
            busy={busy}
            linkPending={linkStatus === 'pending'}
            onSubmit={handleLogin}
            onBrowserLink={handleBrowserLink}
          />
        )}
        {view.kind === 'locked' && (
          <LoginForm unlockOnly email={view.email} error={view.error} busy={busy} onSubmit={handleUnlock} onLogout={handleLogout}
            onPasskeyUnlock={passkeyRegistered ? () => void openPasskeyWindow('unlock') : undefined} />
        )}
        {view.kind === 'unlocked' && (
          <>
            {syncError && <Alert severity="error">{syncError}</Alert>}
            <UnlockedCodes
              vaultKey={view.vault.key}
              sections={toSections(view.vault)}
              vaultMissing={vaultMissing}
              onEntriesSynced={handleEntriesSynced}
              renderFooter={renderFooter}
            />
          </>
        )}
        {view.kind !== 'unlocked' && renderFooter()}
      </main>
    </ThemeProvider>
  );
};
