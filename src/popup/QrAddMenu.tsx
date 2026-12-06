import { useId, useRef, useState } from 'react';
import { Fab, ListItemIcon, ListItemText, Menu, MenuItem } from '@mui/material';
import { Add, ImageOutlined, QrCodeScannerOutlined } from '@web-authenticator/web/lib/materialIcons';
import { t } from './i18n';

type Props = {
  disabled: boolean;
  onScanPage: () => void;
  onScanImage: (file: File) => void;
};

export const QrAddMenu = ({ disabled, onScanPage, onScanImage }: Props) => {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const menuId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const visible = anchor !== null && !disabled;
  const close = () => setAnchor(null);

  return (
    <>
      <Fab
        color="primary"
        size="small"
        type="button"
        disabled={disabled}
        aria-label={t('qrAdd')}
        aria-haspopup="menu"
        aria-expanded={visible}
        aria-controls={visible ? menuId : undefined}
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        <Add />
      </Fab>
      <Menu
        id={menuId}
        anchorEl={anchor}
        open={visible}
        onClose={close}
        disableScrollLock
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        slotProps={{ list: { 'aria-label': t('qrAdd'), dense: true } }}
      >
        <MenuItem onClick={() => {
          close();
          onScanPage();
        }}>
          <ListItemIcon><QrCodeScannerOutlined fontSize="small" /></ListItemIcon>
          <ListItemText>{t('qrScanPage')}</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => {
          close();
          fileInput.current?.click();
        }}>
          <ListItemIcon><ImageOutlined fontSize="small" /></ListItemIcon>
          <ListItemText>{t('qrPickImage')}</ListItemText>
        </MenuItem>
      </Menu>
      <input type="file" accept="image/*" hidden ref={fileInput} onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file && !disabled) onScanImage(file);
      }} />
    </>
  );
};
