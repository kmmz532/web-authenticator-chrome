import { useEffect, useMemo, useState } from 'react';
import { getCurrentStep, getRemainingSeconds, getStepSeconds } from '@web-authenticator/core/crypto/totp';
import type { SecretEntry } from '@web-authenticator/core/types';
import { CodeItem } from './CodeItem';
import { CodeFilters } from './CodeFilters';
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
  busy: boolean;
  onAdvanceCounter: (id: string, counter: number) => void;
};

function matches(secret: SecretEntry, query: string): boolean {
  const tagQuery = query.startsWith('#');
  const term = tagQuery ? query.slice(1) : query;
  const tags = secret.tags ?? [];
  const fields = tagQuery ? tags : [secret.issuer, secret.accountName, secret.folder ?? '', ...tags];
  return fields.some((value) => value.toLowerCase().includes(term));
}

export const CodeList = ({ sections, vaultMissing, busy, onAdvanceCounter }: Props) => {
  const [query, setQuery] = useState('');
  const [folder, setFolder] = useState('');
  const [favorites, setFavorites] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [remaining, setRemaining] = useState(getRemainingSeconds());
  const [step, setStep] = useState(getCurrentStep());

  useEffect(() => {
    const timer = setInterval(() => {
      setRemaining(getRemainingSeconds());
      setStep(getCurrentStep());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const allSecrets = useMemo(() => sections.flatMap((section) => section.secrets), [sections]);
  const folders = useMemo(() => Array.from(new Set(allSecrets.flatMap((secret) => (
    secret.folder && (showHidden || !secret.isHidden) ? [secret.folder] : []
  )))).sort((a, b) => a.localeCompare(b)), [allSecrets, showHidden]);
  const selectedFolder = folders.includes(folder) ? folder : '';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sections
      .map((section) => ({
        ...section,
        secrets: section.secrets.filter((secret) =>
          (showHidden || !secret.isHidden) &&
          (!favorites || secret.isFavorite) &&
          (!selectedFolder || secret.folder === selectedFolder) &&
          (!q || matches(secret, q)),
        ),
      }))
      .filter((section) => section.secrets.length > 0);
  }, [sections, query, favorites, selectedFolder, showHidden]);

  if (allSecrets.length === 0) {
    return <p className="muted center">{vaultMissing ? t('noVaultOnServer') : t('noSecrets')}</p>;
  }

  // 共有Vaultがない場合は、従来どおり見出しを表示しない
  const showTitles = sections.length > 1;
  const showTimer = filtered.some((section) => section.secrets.some((secret) => secret.type !== 'hotp'));
  const expiring = remaining <= 5;

  return (
    <>
      <div className="list-header">
        <input type="search" aria-label={t('search')} placeholder={t('search')} value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
        {showTimer && (
          <span className={`remaining${expiring ? ' expiring' : ''}`}>{t('remainingSeconds', String(remaining))}</span>
        )}
      </div>
      {showTimer && <progress className="code-timer" aria-hidden="true" value={getStepSeconds() - remaining} max={getStepSeconds()} />}
      <CodeFilters folders={folders} folder={selectedFolder} setFolder={setFolder} favorites={favorites} setFavorites={setFavorites}
        showHidden={showHidden} setShowHidden={setShowHidden} hasHidden={allSecrets.some((secret) => secret.isHidden)} />
      {filtered.length === 0 ? (
        <p className="muted center">{t('noResults')}</p>
      ) : (
        <div className="sections">
          {filtered.map((section) => (
            <section key={section.id}>
              {showTitles && <h2 className="section-title">{section.title ?? t('personalVault')}</h2>}
              <ul className="code-list">
                {section.secrets.map((secret) => (
                  <CodeItem
                    key={`${section.id}:${secret.id}`}
                    secret={secret}
                    step={step}
                    expiring={expiring}
                    busy={busy}
                    onAdvanceCounter={section.id === 'personal' ? onAdvanceCounter : undefined}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
};
