import type { FormEvent } from 'react';
import { Alert, Box, Button, Stack, TextField, Typography } from '@mui/material';
import { REGISTRATION_URL } from '../config';
import { t } from './i18n';

type Props = {
  /** ロック解除のみ（メールアドレスの入力欄を表示しない） */
  unlockOnly: boolean;
  email?: string;
  error: string | null;
  busy: boolean;
  onSubmit: (email: string, password: string) => void;
  onLogout?: () => void;
  /** パスキーが登録されている場合の、パスキーでのロック解除 */
  onPasskeyUnlock?: () => void;
  onBrowserLink?: () => void;
  linkPending?: boolean;
};

export const LoginForm = ({ unlockOnly, email: initialEmail = '', error, busy, onSubmit, onLogout, onPasskeyUnlock, onBrowserLink, linkPending }: Props) => {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const email = unlockOnly ? initialEmail : String(fields.get('username') ?? '').trim();
    const password = String(fields.get('password') ?? '');
    if (!password || !email) return;
    onSubmit(email, password);
  };

  return (
    <Box component="form" method="post" onSubmit={handleSubmit}>
      <Stack spacing={1.5}>
        {unlockOnly ? (
          <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{initialEmail}</Typography>
        ) : (
          <TextField
            id="username"
            name="username"
            label={t('email')}
            size="small"
            type="email"
            autoComplete="username"
            defaultValue={initialEmail}
            required
            autoFocus
          />
        )}
        <TextField
          type="password"
          id="current-password"
          name="password"
          label={t('masterPassword')}
          size="small"
          autoComplete="current-password"
          required
          autoFocus={unlockOnly}
        />
        {error && <Alert severity="error">{error}</Alert>}
        <Button type="submit" variant="contained" disabled={busy}>
          {busy ? t('processing') : unlockOnly ? t('unlock') : t('login')}
        </Button>
        {onPasskeyUnlock && (
          <Button type="button" variant="outlined" onClick={onPasskeyUnlock} disabled={busy}>{t('passkeyUnlock')}</Button>
        )}
        {onBrowserLink && (
          <Button type="button" onClick={onBrowserLink} disabled={busy || linkPending}>
            {t(linkPending ? 'processing' : 'browserLink')}
          </Button>
        )}
        {!unlockOnly && (
          <Button href={REGISTRATION_URL} target="_blank" rel="noopener noreferrer">{t('createAccount')}</Button>
        )}
        {onLogout && (
          <Button type="button" onClick={onLogout} disabled={busy}>{t('logout')}</Button>
        )}
      </Stack>
    </Box>
  );
};
