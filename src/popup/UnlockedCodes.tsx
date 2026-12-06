import { useEffect, useState } from 'react';
import type { SecretEntry } from '@web-authenticator/core/types';
import { loadLocalEntries, removeLocalEntries } from '../lib/localEntries';
import { advanceHotpCounter, createEntry, syncEntries, type EntryDraft } from '../lib/personalEntries';
import { parsePageQr, scanPageQr } from '../lib/pageQr';
import { CodeList, type CodeSection } from './CodeList';
import { t } from './i18n';

type Props = {
  vaultKey: CryptoKey;
  sections: CodeSection[];
  vaultMissing: boolean;
  onEntriesSynced: (key: CryptoKey, secrets: SecretEntry[]) => void;
};

export const UnlockedCodes = ({ vaultKey, sections, vaultMissing, onEntriesSynced }: Props) => {
  const [entries, setEntries] = useState<SecretEntry[] | null>(null);
  const [draft, setDraft] = useState<EntryDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let current = true;
    void loadLocalEntries(vaultKey).then((localEntries) => {
      if (current) setEntries(localEntries);
    }).catch(() => {
      if (current) setError('qrStorageError');
    });
    return () => { current = false; };
  }, [vaultKey]);

  const scan = async () => {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const data = await scanPageQr();
      if (data === null) {
        setError('qrNotFound');
        return;
      }
      try {
        setDraft(parsePageQr(data));
      } catch {
        setError('qrUnsupported');
      }
    } catch {
      setError('qrCaptureError');
    } finally {
      setBusy(false);
    }
  };

  const save = async (additions: SecretEntry[], migrateLocal: boolean) => {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const secrets = await syncEntries(vaultKey, additions);
      onEntriesSynced(vaultKey, secrets);
      if (migrateLocal) {
        try {
          await removeLocalEntries(vaultKey, additions);
          setEntries(await loadLocalEntries(vaultKey));
        } catch {
          setError('qrCleanupError');
        }
      } else {
        setDraft(null);
      }
      setSaved(true);
    } catch {
      setError('qrSaveError');
    } finally {
      setBusy(false);
    }
  };

  const advanceCounter = async (id: string, counter: number) => {
    setBusy(true);
    setError(null);
    try {
      onEntriesSynced(vaultKey, await advanceHotpCounter(vaultKey, id, counter));
    } catch {
      setError('hotpAdvanceError');
    } finally {
      setBusy(false);
    }
  };

  const codeSections = entries?.length
    ? [...sections, { id: 'local', title: t('localEntries'), secrets: entries }]
    : sections;

  return (
    <>
      {draft ? (
        <section className="form" aria-label={t('qrConfirm')}>
          <strong>{t('qrConfirm')}</strong>
          <div className="qr-label" dir="auto">{[draft.issuer, draft.accountName].filter(Boolean).join(' / ') || t('qrUnnamed')}</div>
          <p className="muted small">{t('qrSyncNote')}</p>
          <div className="actions">
            <button type="button" className="primary" disabled={busy} onClick={() => void save([createEntry(draft)], false)}>{t('qrAdd')}</button>
            <button type="button" className="text" disabled={busy} onClick={() => {
              setDraft(null);
              setError(null);
            }}>{t('qrCancel')}</button>
          </div>
        </section>
      ) : (
        <button type="button" className="primary" disabled={busy} onClick={scan}>{t('qrScanPage')}</button>
      )}
      {Boolean(entries?.length) && (
        <button type="button" className="text" disabled={busy} onClick={() => void save(entries ?? [], true)}>{t('qrSyncLocal')}</button>
      )}
      {error && <p className="error" role="alert">{t(error)}</p>}
      {saved && <p className="muted small" role="status">{t('qrSaved')}</p>}
      <CodeList sections={codeSections} vaultMissing={vaultMissing} busy={busy} onAdvanceCounter={advanceCounter} />
    </>
  );
};
