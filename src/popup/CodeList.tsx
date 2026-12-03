import { useEffect, useMemo, useState } from 'react';
import { getCurrentStep, getRemainingSeconds } from '@web-authenticator/core/crypto/totp';
import type { SecretEntry } from '@web-authenticator/core/types';
import { CodeItem } from './CodeItem';
import { t } from './i18n';

export interface CodeSection {
  id: string;
  /** 見出し（個人Vaultは null） */
  title: string | null;
  secrets: SecretEntry[];
}

type Props = {
  sections: CodeSection[];
  /** サーバーに個人Vaultが存在しない */
  vaultMissing: boolean;
};

function matches(secret: SecretEntry, query: string): boolean {
  return secret.issuer.toLowerCase().includes(query) || secret.accountName.toLowerCase().includes(query);
}

export const CodeList = ({ sections, vaultMissing }: Props) => {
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
    return sections
      .map((section) => ({ ...section, secrets: q ? section.secrets.filter((s) => matches(s, q)) : section.secrets }))
      .filter((section) => section.secrets.length > 0);
  }, [sections, query]);

  const total = sections.reduce((sum, section) => sum + section.secrets.length, 0);
  if (total === 0) {
    return <p className="muted center">{vaultMissing ? t('noVaultOnServer') : t('noSecrets')}</p>;
  }

  // 共有Vaultがない場合は、従来どおり見出しを表示しない
  const showTitles = sections.length > 1;

  return (
    <>
      <div className="list-header">
        <input type="search" placeholder={t('search')} value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
        <span className={`remaining${remaining <= 5 ? ' expiring' : ''}`}>{t('remainingSeconds', String(remaining))}</span>
      </div>
      {filtered.length === 0 ? (
        <p className="muted center">{t('noResults')}</p>
      ) : (
        <div className="sections">
          {filtered.map((section) => (
            <section key={section.id}>
              {showTitles && <h2 className="section-title">{section.title ?? t('personalVault')}</h2>}
              <ul className="code-list">
                {section.secrets.map((secret) => (
                  <CodeItem key={`${section.id}:${secret.id}`} secret={secret} step={step} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
};
