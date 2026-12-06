import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, Button, Card, Stack, Typography } from '@mui/material';
import type { SecretEntry } from '@web-authenticator/core/types';
import { loadLocalEntries, removeLocalEntries } from '../lib/localEntries';
import { advanceHotpCounter, createEntry, syncEntries, type EntryDraft } from '../lib/personalEntries';
import { parseOtpQr, scanImageQr, scanPageQr } from '../lib/qrImport';
import { CodeList, type CodeSection } from './CodeList';
import { QrAddMenu } from './QrAddMenu';
import { t } from './i18n';

type Props = {
  vaultKey: CryptoKey;
  sections: CodeSection[];
  vaultMissing: boolean;
  onEntriesSynced: (key: CryptoKey, secrets: SecretEntry[]) => void;
  renderFooter: (action?: ReactNode) => ReactNode;
};

export const UnlockedCodes = ({ vaultKey, sections, vaultMissing, onEntriesSynced, renderFooter }: Props) => {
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
      {draft && (
        <Card component="section" aria-label={t('qrConfirm')} sx={{ p: 2 }}>
          <Stack spacing={1}>
            <Typography component="h2" variant="h6">{t('qrConfirm')}</Typography>
            <Typography dir="auto" sx={{ overflowWrap: 'anywhere', maxHeight: '5em', overflowY: 'auto' }}>
              {[draft.issuer, draft.accountName].filter(Boolean).join(' / ') || t('qrUnnamed')}
            </Typography>
            <Typography variant="body2" color="text.secondary">{t('qrSyncNote')}</Typography>
            <Stack direction="row" spacing={1} justifyContent="flex-end">
              <Button type="button" size="small" disabled={busy} onClick={() => {
                setDraft(null);
                setError(null);
              }}>{t('qrCancel')}</Button>
              <Button type="button" variant="contained" size="small" disabled={busy} onClick={() => void save([createEntry(draft)], false)}>{t('qrAdd')}</Button>
            </Stack>
          </Stack>
        </Card>
      )}
      {Boolean(entries?.length) && (
        <Button type="button" size="small" disabled={busy} onClick={() => void save(entries ?? [], true)}>{t('qrSyncLocal')}</Button>
      )}
      {error && <Alert severity="error">{t(error)}</Alert>}
      {saved && <Alert severity="success" role="status">{t('qrSaved')}</Alert>}
      <CodeList sections={codeSections} vaultMissing={vaultMissing} busy={busy} onAdvanceCounter={advanceCounter} />
      {renderFooter(
        <QrAddMenu
          disabled={busy || draft !== null}
          onScanPage={() => void scan(scanPageQr, 'qrNotFound', 'qrCaptureError')}
          onScanImage={scanImage}
        />,
      )}
    </>
  );
};
