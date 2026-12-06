import { useEffect, useRef, useState } from 'react';
import { alpha, Box, ButtonBase, Chip, IconButton, useTheme } from '@mui/material';
import { generateHOTP, generateTOTP, getStepSeconds } from '@web-authenticator/core/crypto/totp';
import { COPIED_DISPLAY_MS, REVEAL_DISPLAY_MS } from '../config';
import type { SecretEntry } from '@web-authenticator/core/types';
import SecretCardIcon from '@web-authenticator/web/components/ui/parts/SecretCardIcon';
import { SecretCardContent } from '@web-authenticator/web/components/ui/parts/SecretCardContent';
import { TotpDisplay } from '@web-authenticator/web/components/ui/parts/TotpDisplay';
import { GroupsOutlined, RefreshOutlined } from '@web-authenticator/web/lib/materialIcons';
import { t } from './i18n';

/** 非表示に設定したコードの伏せ字（Web版と同じ） */
const MASKED_CODE = '••••••';

type Props = {
  secret: SecretEntry;
  /** 所属する共有Vaultなどの名前（個人Vaultは undefined） */
  vaultName?: string;
  /** 現在のTOTPステップ番号（切り替わったときだけコードを再計算する） */
  step: number;
  remaining: number;
  progress: number;
  expiring: boolean;
  busy: boolean;
  onAdvanceCounter?: (id: string, counter: number) => void;
};

export const CodeItem = ({ secret, vaultName, step, remaining, progress, expiring, busy, onAdvanceCounter }: Props) => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const [code, setCode] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<'copied' | 'error' | null>(null);
  const [generationFailed, setGenerationFailed] = useState(false);
  // Web版と同じく、非表示のコードはクリックで一定時間だけ表示する
  const [revealed, setRevealed] = useState(!secret.isHidden);
  const revealTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isHotp = secret.type === 'hotp';
  const counter = secret.counter ?? 0;
  const codeStep = isHotp ? null : step;
  const isExpiring = !isHotp && expiring;

  useEffect(() => {
    setRevealed(!secret.isHidden);
  }, [secret.isHidden]);

  useEffect(() => () => {
    if (revealTimer.current) clearTimeout(revealTimer.current);
  }, []);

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

  const handleClick = async () => {
    if (!revealed) {
      setRevealed(true);
      if (revealTimer.current) clearTimeout(revealTimer.current);
      revealTimer.current = setTimeout(() => setRevealed(false), REVEAL_DISPLAY_MS);
      return;
    }
    try {
      const currentCode = isHotp ? await generateHOTP(secret.secret, counter) : await generateTOTP(secret.secret);
      await navigator.clipboard.writeText(currentCode);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('error');
    }
  };

  return (
    <Box component="li" sx={{
      listStyle: 'none',
      borderBottom: `1px solid ${theme.palette.divider}`,
      '&:last-child': { borderBottom: 'none' },
      background: secret.isFavorite ? alpha(theme.palette.primary.main, isLight ? 0.05 : 0.03) : 'transparent',
    }}>
      <Box sx={{ display: 'flex', alignItems: 'center' }}>
        <ButtonBase type="button" onClick={handleClick} disabled={!code}
          sx={{
            flex: 1, minWidth: 0, display: 'block', py: 1, px: 1.25, textAlign: 'start', color: 'text.primary',
            transition: 'background 0.3s ease-out',
            '&:hover': { background: isLight ? 'rgba(0, 0, 0, 0.03)' : 'rgba(255, 255, 255, 0.03)' },
            '&:active': { background: isLight ? 'rgba(0, 0, 0, 0.08)' : 'rgba(255, 255, 255, 0.08)', transition: 'none' },
            '&.Mui-focusVisible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: -2 },
          }}>
          <SecretCardContent
            compact
            icon={<SecretCardIcon
              secret={secret}
              globalProgress={progress}
              globalRemaining={remaining}
              isExpiring={isExpiring}
              revealed={revealed}
              hiddenLabel={t('tapToReveal')}
              allowRemoteImages={false}
              compact
            />}
            issuer={secret.issuer || t('qrUnnamed')}
            accountName={secret.accountName}
            badges={vaultName && (
              <Chip
                icon={<GroupsOutlined sx={{ fontSize: '0.75rem !important' }} />}
                label={vaultName}
                size="small"
                color="primary"
                variant="outlined"
                sx={{ height: 16, fontSize: '0.65rem', maxWidth: 100 }}
              />
            )}
          >
            {generationFailed
              ? <Box component="span" sx={{ color: 'error.main', fontSize: 12 }}>{t('errorCode')}</Box>
              : <TotpDisplay code={revealed ? code ?? '------' : MASKED_CODE} isExpiring={isExpiring} compact />}
          </SecretCardContent>
        </ButtonBase>
        {isHotp && onAdvanceCounter && (
          <IconButton
            type="button"
            size="small"
            disabled={busy || counter >= Number.MAX_SAFE_INTEGER}
            aria-label={t('hotpAdvanceAccount', secret.issuer || secret.accountName)}
            onClick={() => onAdvanceCounter(secret.id, counter)}
          >
            <RefreshOutlined fontSize="small" />
          </IconButton>
        )}
      </Box>
      <Box component="span" role="status" sx={{
        display: copyStatus ? 'block' : 'none', px: 1.25, pb: 0.5, textAlign: 'end', fontSize: 11,
        color: copyStatus === 'error' ? 'error.main' : 'text.secondary',
      }}>
        {copyStatus && t(copyStatus === 'copied' ? 'copied' : 'errorCopy')}
      </Box>
    </Box>
  );
};
