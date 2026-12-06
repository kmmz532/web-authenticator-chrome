import type { FormEvent } from 'react';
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
  onBrowserLink?: () => void;
  linkPending?: boolean;
};

export const LoginForm = ({ unlockOnly, email: initialEmail = '', error, busy, onSubmit, onLogout, onBrowserLink, linkPending }: Props) => {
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
    <form className="form" method="post" onSubmit={handleSubmit}>
      <label className="field" htmlFor="username">
        <span>{t('email')}</span>
        <input
          id="username"
          name="username"
          type="email"
          autoComplete="username"
          defaultValue={initialEmail}
          readOnly={unlockOnly}
          required
          autoFocus={!unlockOnly}
        />
      </label>
      <label className="field" htmlFor="current-password">
        <span>{t('masterPassword')}</span>
        <input
          type="password"
          id="current-password"
          name="password"
          autoComplete="current-password"
          required
          autoFocus={unlockOnly}
        />
      </label>
      {error && <p className="error">{error}</p>}
      <button type="submit" className="primary" disabled={busy}>
        {busy ? t('processing') : unlockOnly ? t('unlock') : t('login')}
      </button>
      {onBrowserLink && (
        <button type="button" className="text" onClick={onBrowserLink} disabled={busy || linkPending}>
          {t(linkPending ? 'processing' : 'browserLink')}
        </button>
      )}
      {!unlockOnly && (
        <a className="registration-link" href={REGISTRATION_URL} target="_blank" rel="noopener noreferrer">
          {t('createAccount')}
        </a>
      )}
      {onLogout && (
        <button type="button" className="text" onClick={onLogout} disabled={busy}>
          {t('logout')}
        </button>
      )}
    </form>
  );
};
