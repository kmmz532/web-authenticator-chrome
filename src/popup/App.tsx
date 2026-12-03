import { useCallback, useEffect, useState } from 'react';
import { isOriginNotAllowed } from '../lib/api';
import { getSession } from '../lib/storage';
import { hasVault, lock, login, logout, refresh, unlock, unlockWithCachedKey, type UnlockedVault } from '../lib/vault';
import { CodeList, type CodeSection } from './CodeList';
import { LoginForm } from './LoginForm';
import { t } from './i18n';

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
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [vaultMissing, setVaultMissing] = useState(false);

  useEffect(() => {
    if (view.kind !== 'unlocked') return;
    hasVault().then((exists) => setVaultMissing(!exists));
  }, [view]);

  const showUnlocked = useCallback(async (vault: UnlockedVault) => {
    setView({ kind: 'unlocked', vault });
    setSyncError(null);
    try {
      setView({ kind: 'unlocked', vault: await refresh(vault.key) });
    } catch (err) {
      if (err instanceof Error && err.message === 'session_expired') {
        await logout();
        setView({ kind: 'login', error: t('errorSessionExpired') });
      } else {
        setSyncError(t('errorSync'));
      }
    }
  }, []);

  useEffect(() => {
    (async () => {
      const session = await getSession();
      if (!session) {
        setView({ kind: 'login', error: null });
        return;
      }
      const cached = await unlockWithCachedKey();
      if (cached) {
        await showUnlocked(cached);
      } else {
        setView({ kind: 'locked', email: session.email, error: null });
      }
    })();
  }, [showUnlocked]);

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
    const session = await getSession();
    await lock();
    setView(session ? { kind: 'locked', email: session.email, error: null } : { kind: 'login', error: null });
  };

  const handleLogout = async () => {
    setBusy(true);
    await logout();
    setBusy(false);
    setView({ kind: 'login', error: null });
  };

  return (
    <main className="popup">
      <header className="header">
        <h1>{t('extName')}</h1>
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

      {view.kind === 'login' && <LoginForm unlockOnly={false} error={view.error} busy={busy} onSubmit={handleLogin} />}
      {view.kind === 'locked' && (
        <LoginForm unlockOnly email={view.email} error={view.error} busy={busy} onSubmit={handleUnlock} onLogout={handleLogout} />
      )}
      {view.kind === 'unlocked' && (
        <>
          {syncError && <p className="error">{syncError}</p>}
          <CodeList sections={toSections(view.vault)} vaultMissing={vaultMissing} />
        </>
      )}
    </main>
  );
};
