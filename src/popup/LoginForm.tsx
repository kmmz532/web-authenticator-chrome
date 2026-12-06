import { useState, type FormEvent } from 'react';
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
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!password || (!unlockOnly && !email.trim())) return;
    onSubmit(email, password);
  };

  return (
    <form className="form" onSubmit={handleSubmit}>
      {unlockOnly ? (
        <p className="muted">{initialEmail}</p>
      ) : (
        <label className="field">
          <span>{t('email')}</span>
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </label>
      )}
      <label className="field">
        <span>{t('masterPassword')}</span>
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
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
