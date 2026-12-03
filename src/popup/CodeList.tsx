import { useEffect, useMemo, useState } from 'react';
import { getCurrentStep, getRemainingSeconds } from '@web-authenticator/core/crypto/totp';
import type { SecretEntry } from '@web-authenticator/core/types';
import { CodeItem } from './CodeItem';
import { t } from './i18n';

type Props = {
  secrets: SecretEntry[];
  /** サーバーにVaultが存在しない */
  vaultMissing: boolean;
};

export const CodeList = ({ secrets, vaultMissing }: Props) => {
  const [query, setQuery] = useState('');
  const [remaining, setRemaining] = useState(getRemainingSeconds());
  const [step, setStep] = useState(getCurrentStep());

  useEffect(() => {
    const timer = setInterval(() => {
      setRemaining(getRemainingSeconds());
      setStep(getCurrentStep());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return secrets;
    return secrets.filter((s) => s.issuer.toLowerCase().includes(q) || s.accountName.toLowerCase().includes(q));
  }, [secrets, query]);

  if (secrets.length === 0) {
    return <p className="muted center">{vaultMissing ? t('noVaultOnServer') : t('noSecrets')}</p>;
  }

  return (
    <>
      <div className="list-header">
        <input type="search" placeholder={t('search')} value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
        <span className={`remaining${remaining <= 5 ? ' expiring' : ''}`}>{t('remainingSeconds', String(remaining))}</span>
      </div>
      {filtered.length === 0 ? (
        <p className="muted center">{t('noResults')}</p>
      ) : (
        <ul className="code-list">
          {filtered.map((secret) => (
            <CodeItem key={secret.id} secret={secret} step={step} />
          ))}
        </ul>
      )}
    </>
  );
};
