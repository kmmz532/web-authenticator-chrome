import { useCallback, useEffect, useRef, useState } from 'react';
import type { SecretEntry } from '@web-authenticator/core/types';
import { loadLocalEntries, removeLocalEntries } from '../lib/localEntries';
import { advanceHotpCounter, createEntry, syncEntries, type EntryDraft } from '../lib/personalEntries';
import { parseOtpQr, scanImageQr, scanPageQr } from '../lib/qrImport';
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
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let current = true;
    void loadLocalEntries(vaultKey).then((localEntries) => {
      if (current) setEntries(localEntries);
    }).catch(() => {
      if (current) setError('qrStorageError');
    });
    return () => { current = false; };
  }, [vaultKey]);

  const scan = useCallback(async (read: () => Promise<string | null>, notFound: string, failed: string) => {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const data = await read();
      if (data === null) {
        setError(notFound);
        return;
      }
      try {
        setDraft(parseOtpQr(data));
      } catch {
        setError('qrUnsupported');
      }
    } catch (error) {
      setError(error instanceof Error && error.message === 'qr_image_too_large' ? 'qrImageTooLarge' : failed);
    } finally {
      setBusy(false);
    }
  }, []);

  const scanImage = useCallback((file: File) => {
    void scan(() => scanImageQr(file), 'qrImageNotFound', 'qrImageError');
  }, [scan]);

  useEffect(() => {
    if (busy || draft) return;
    const handlePaste = (event: ClipboardEvent) => {
      const image = Array.from(event.clipboardData?.files ?? []).find((file) => file.type.startsWith('image/'));
      if (!image) return;
      event.preventDefault();
      scanImage(image);
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [busy, draft, scanImage]);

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
        <div className="qr-sources">
          <button type="button" className="primary" disabled={busy} onClick={() => void scan(scanPageQr, 'qrNotFound', 'qrCaptureError')}>
            {t('qrScanPage')}
          </button>
          <button type="button" className="text" disabled={busy} onClick={() => fileInput.current?.click()}>
            {t('qrPickImage')}
          </button>
          <input type="file" accept="image/*" hidden ref={fileInput} onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file && !busy) scanImage(file);
          }} />
        </div>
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
