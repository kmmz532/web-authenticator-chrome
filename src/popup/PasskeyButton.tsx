import { IconButton, Tooltip } from '@mui/material';
import { FingerprintOutlined } from '@web-authenticator/web/lib/materialIcons';
import { openPasskeyWindow, removePasskey } from '../lib/passkey';
import { t } from './i18n';

type Props = {
  registered: boolean;
  onChange: () => void;
};

/** ヘッダーのパスキー登録・削除ボタン */
export const PasskeyButton = ({ registered, onChange }: Props) => {
  const label = t(registered ? 'passkeyRemove' : 'passkeySetup');
  const handleClick = async () => {
    if (!registered) {
      await openPasskeyWindow('register');
      return;
    }
    await removePasskey();
    onChange();
  };

  return (
    <Tooltip title={label}>
      <IconButton size="small" onClick={() => void handleClick()} aria-label={label} aria-pressed={registered}
        sx={{ color: registered ? 'primary.main' : 'text.secondary', '&:hover': { color: 'primary.main' } }}>
        <FingerprintOutlined fontSize="small" />
      </IconButton>
    </Tooltip>
  );
};
