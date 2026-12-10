import { useMemo, useState, type FormEvent } from 'react';
import { ThemeProvider } from '@mui/material/styles';
import { Alert, Box, Button, CssBaseline, Stack, TextField, Typography } from '@mui/material';
import { getTheme } from '@web-authenticator/web/lib/theme';
import { PrfUnsupportedError } from '@web-authenticator/core/crypto/passkeyPrf';
import { registerPasskey, unlockWithPasskey, type PasskeyWindowMode } from '../lib/passkey';
import { getInitialTheme } from '../popup/theme';
import { t } from '../popup/i18n';
import { PASSKEY_DONE_CLOSE_MS } from '../config';
import { SessionExpiredError } from '../lib/vault';

function readMode(): PasskeyWindowMode {
  return new URLSearchParams(location.search).get('mode') === 'register' ? 'register' : 'unlock';
}

/** 失敗の理由を、表示用の文言に変換する */
function errorMessage(error: unknown): string {
  if (error instanceof PrfUnsupportedError) return t('passkeyUnsupported');
  if (error instanceof SessionExpiredError) return t('errorSessionExpired');
  if (error instanceof DOMException && error.name === 'NotAllowedError') return t('passkeyCancelled');
  if (error instanceof DOMException && error.name === 'SecurityError') return t('passkeySecurityError');
  if (error instanceof Error && error.message === 'passkey_secret_unreadable') return t('passkeyUnreadable');
  if (error instanceof Error && error.message === 'passkey_not_registered') return t('passkeyNotRegistered');
  if (error instanceof DOMException && error.name === 'OperationError') return t('errorUnlock');
  if (error instanceof Error && error.message === 'passkey_outdated') return t('passkeyOutdated');
  return t('passkeyError');
}

/** 処理が終わったら、ポップアップを開き直してウィンドウを閉じる */
async function finish(): Promise<void> {
  // 認証用の popup window にはツールバーがないため、起点の通常ウィンドウを指定する。
  const rawWindowId = new URLSearchParams(location.search).get('sourceWindowId');
  if (rawWindowId === null || !/^\d+$/.test(rawWindowId) || !chrome.action.openPopup) return;
  const windowId = Number(rawWindowId);
  if (!Number.isSafeInteger(windowId)) return;
  const authWindow = await chrome.windows.getCurrent().catch(() => undefined);
  try {
    await chrome.windows.update(windowId, { focused: true });
    await chrome.action.openPopup({ windowId });
    setTimeout(() => window.close(), PASSKEY_DONE_CLOSE_MS);
  } catch {
    // Chrome 122〜126 や起点ウィンドウが閉じられた場合は成功画面を残す。
    if (authWindow?.id !== undefined) {
      await chrome.windows.update(authWindow.id, { focused: true }).catch(() => undefined);
    }
  }
}

export const PasskeyPage = () => {
  const mode = readMode();
  const theme = useMemo(() => getTheme(getInitialTheme()), []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setDone(true);
      await finish();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get('password') ?? '');
    if (!password || busy) return;
    void run(() => registerPasskey(password));
  };

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box component="main" sx={{ p: 2.5 }}>
        <Stack spacing={1.5}>
          <Typography component="h1" sx={{ fontSize: 16, fontWeight: 700 }}>
            {t(mode === 'register' ? 'passkeyRegisterTitle' : 'passkeyUnlockTitle')}
          </Typography>
          {done ? (
            <>
              <Alert severity="success" role="status">{t(mode === 'register' ? 'passkeyRegistered' : 'passkeyUnlocked')}</Alert>
              <Typography variant="body2" color="text.secondary">{t('passkeyReturnToPopup')}</Typography>
              <Button type="button" onClick={() => window.close()}>{t('passkeyClose')}</Button>
            </>
          ) : mode === 'register' ? (
            <Box component="form" method="post" onSubmit={handleRegister}>
              <Stack spacing={1.5}>
                <Typography variant="body2" color="text.secondary">{t('passkeyRegisterDesc')}</Typography>
                <TextField type="password" name="password" label={t('masterPassword')} size="small" autoComplete="current-password" required autoFocus />
                <Button type="submit" variant="contained" disabled={busy}>{busy ? t('processing') : t('passkeyRegister')}</Button>
              </Stack>
            </Box>
          ) : (
            <>
              <Typography variant="body2" color="text.secondary">{t('passkeyUnlockDesc')}</Typography>
              <Button type="button" variant="contained" disabled={busy} onClick={() => void run(unlockWithPasskey)} autoFocus>
                {busy ? t('processing') : t('passkeyUnlock')}
              </Button>
            </>
          )}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </Box>
    </ThemeProvider>
  );
};
