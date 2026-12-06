import { useEffect, useState } from 'react';
import { generateHOTP, generateTOTP, getStepSeconds } from '@web-authenticator/core/crypto/totp';
import { COPIED_DISPLAY_MS } from '../config';
import type { SecretEntry } from '@web-authenticator/core/types';
import { t } from './i18n';

type Props = {
  secret: SecretEntry;
  /** 現在のTOTPステップ番号（切り替わったときだけコードを再計算する） */
  step: number;
  expiring: boolean;
  busy: boolean;
  onAdvanceCounter?: (id: string, counter: number) => void;
};

export const CodeItem = ({ secret, step, expiring, busy, onAdvanceCounter }: Props) => {
  const [code, setCode] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<'copied' | 'error' | null>(null);
  const [generationFailed, setGenerationFailed] = useState(false);
  const isHotp = secret.type === 'hotp';
  const counter = secret.counter ?? 0;
  const codeStep = isHotp ? null : step;

  useEffect(() => {
    let cancelled = false;
    setCode(null);
    setGenerationFailed(false);
    const generate = codeStep === null
      ? generateHOTP(secret.secret, counter)
      : generateTOTP(secret.secret, codeStep * getStepSeconds() * 1000);
    generate
      .then((value) => {
        if (!cancelled) setCode(value);
      })
      .catch(() => {
        if (!cancelled) setGenerationFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [secret.secret, counter, codeStep]);

  useEffect(() => {
    if (!copyStatus) return;
    const timer = setTimeout(() => setCopyStatus(null), COPIED_DISPLAY_MS);
    return () => clearTimeout(timer);
  }, [copyStatus]);

  const handleCopy = async () => {
    try {
      const currentCode = isHotp ? await generateHOTP(secret.secret, counter) : await generateTOTP(secret.secret);
      await navigator.clipboard.writeText(currentCode);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('error');
    }
  };

  return (
    <li>
      <button type="button" className="code-item" data-favorite={Boolean(secret.isFavorite)} onClick={handleCopy} disabled={!code}>
        <span className="issuer-avatar" aria-hidden="true">{Array.from(secret.issuer)[0]?.toUpperCase() ?? '?'}</span>
        <span className="code-meta">
          <span className="issuer">{secret.issuer}</span>
          <span className="account">{secret.accountName}</span>
        </span>
        <span className="code-value">
          <span className={generationFailed ? 'error' : `otp${!isHotp && expiring ? ' expiring' : ''}`}>
            {generationFailed ? t('errorCode') : code ? `${code.slice(0, 3)} ${code.slice(3)}` : '--- ---'}
          </span>
          {isHotp && <span className="muted small">{t('hotpCounter', String(counter))}</span>}
        </span>
      </button>
      {isHotp && onAdvanceCounter && (
        <button
          type="button"
          className="text hotp-advance"
          disabled={busy || counter >= Number.MAX_SAFE_INTEGER}
          aria-label={t('hotpAdvanceAccount', secret.issuer || secret.accountName)}
          onClick={() => onAdvanceCounter(secret.id, counter)}
        >
          {t('hotpAdvance')}
        </button>
      )}
      <span role="status" className={copyStatus === 'error' ? 'error' : 'muted small'}>
        {copyStatus && t(copyStatus === 'copied' ? 'copied' : 'errorCopy')}
      </span>
    </li>
  );
};
