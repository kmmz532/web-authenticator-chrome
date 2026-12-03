import { useEffect, useState } from 'react';
import { generateHOTP, generateTOTP } from '@web-authenticator/core/crypto/totp';
import type { SecretEntry } from '@web-authenticator/core/types';
import { t } from './i18n';

type Props = {
  secret: SecretEntry;
  /** 現在のTOTPステップ番号（切り替わったときだけコードを再計算する） */
  step: number;
};

const COPIED_DISPLAY_MS = 1500;

export const CodeItem = ({ secret, step }: Props) => {
  const [code, setCode] = useState('------');
  const [copied, setCopied] = useState(false);
  const isHotp = secret.type === 'hotp';

  useEffect(() => {
    let cancelled = false;
    const generate = isHotp ? generateHOTP(secret.secret, secret.counter || 0) : generateTOTP(secret.secret);
    generate
      .then((value) => {
        if (!cancelled) setCode(value);
      })
      .catch(() => {
        if (!cancelled) setCode('ERROR');
      });
    return () => {
      cancelled = true;
    };
  }, [secret.secret, secret.counter, isHotp, step]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_DISPLAY_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    if (!/^\d+$/.test(code)) return;
    await navigator.clipboard.writeText(code);
    setCopied(true);
  };

  return (
    <li>
      <button type="button" className="code-item" onClick={handleCopy}>
        <span className="code-meta">
          <span className="issuer">{secret.issuer}</span>
          <span className="account">{secret.accountName}</span>
        </span>
        <span className="code-value">
          {copied ? t('copied') : `${code.slice(0, 3)} ${code.slice(3)}`}
          {isHotp && <span className="muted small">{t('hotpCounter', String(secret.counter || 0))}</span>}
        </span>
      </button>
    </li>
  );
};
