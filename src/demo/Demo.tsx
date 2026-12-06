import { useMemo, useState } from 'react';
import { Button, CssBaseline, IconButton, MenuItem, TextField, ThemeProvider, Tooltip, Typography } from '@mui/material';
import { LockOutlined, SyncOutlined } from '@web-authenticator/web/lib/materialIcons';
import type { SecretEntry } from '@web-authenticator/core/types';
import { isThemeMode, type ThemeMode } from '@web-authenticator/core/themeTokens';
import { CodeList } from '../popup/CodeList';
import { t } from '../popup/i18n';
import { getTheme } from '@web-authenticator/web/lib/theme';
import { getThemeStyle, themeLabels } from '../popup/theme';
import { API_BASE_URL } from '../config';

type DemoLocale = 'en' | 'ja';

const sampleSecrets: Record<DemoLocale, SecretEntry[]> = {
  ja: [
    { id: 'sample-1', issuer: 'GitHub', accountName: '開発用アカウント', secret: 'JBSWY3DPEHPK3PXP', folder: '仕事', isFavorite: true, createdAt: 0, updatedAt: 0 },
    { id: 'sample-2', issuer: 'Google', accountName: 'demo@example.com', secret: 'GEZDGNBVGY3TQOJQ', folder: '個人', createdAt: 0, updatedAt: 0 },
    { id: 'sample-3', issuer: 'Amazon', accountName: '買い物用アカウント', secret: 'MFRGGZDFMZTWQ2LK', folder: '個人', createdAt: 0, updatedAt: 0 },
    { id: 'sample-4', issuer: 'Microsoft', accountName: 'work@example.com', secret: 'KRUGS4ZANFZSAYJA', folder: '仕事', createdAt: 0, updatedAt: 0 },
  ],
  en: [
    { id: 'sample-1', issuer: 'GitHub', accountName: 'developer', secret: 'JBSWY3DPEHPK3PXP', folder: 'Work', isFavorite: true, createdAt: 0, updatedAt: 0 },
    { id: 'sample-2', issuer: 'Google', accountName: 'demo@example.com', secret: 'GEZDGNBVGY3TQOJQ', folder: 'Personal', createdAt: 0, updatedAt: 0 },
    { id: 'sample-3', issuer: 'Amazon', accountName: 'shopping account', secret: 'MFRGGZDFMZTWQ2LK', folder: 'Personal', createdAt: 0, updatedAt: 0 },
    { id: 'sample-4', issuer: 'Microsoft', accountName: 'work@example.com', secret: 'KRUGS4ZANFZSAYJA', folder: 'Work', createdAt: 0, updatedAt: 0 },
  ],
};

export const Demo = ({ locale }: { locale: DemoLocale }) => {
  const [theme, setTheme] = useState<ThemeMode>('light');
  const muiTheme = useMemo(() => getTheme(theme), [theme]);

  return (
    <ThemeProvider theme={muiTheme}>
      <CssBaseline />
      <div className="demo-page">
        <main className="popup demo-extension" style={getThemeStyle(theme)}>
          <header className="demo-extension-header">
            <Typography component="h1">{t('extName')}</Typography>
            <div>
              <Tooltip title={t('refresh')}>
                <IconButton size="small" aria-label={t('refresh')} disabled><SyncOutlined fontSize="small" /></IconButton>
              </Tooltip>
              <Tooltip title={t('lock')}>
                <IconButton size="small" aria-label={t('lock')} disabled><LockOutlined fontSize="small" /></IconButton>
              </Tooltip>
            </div>
          </header>
          <CodeList
            sections={[{ id: 'personal', title: null, secrets: sampleSecrets[locale] }]}
            vaultMissing={false}
            busy={false}
            autoFocus={false}
            onAdvanceCounter={() => undefined}
          />
          <footer className="popup-footer">
            <TextField
              select
              size="small"
              value={theme}
              slotProps={{ select: { inputProps: { 'aria-label': t('theme') }, MenuProps: { slotProps: { list: { dense: true } } } } }}
              sx={{ '& .MuiSelect-select': { py: 0.5, fontSize: 13 } }}
              onChange={(event) => {
                const mode = event.target.value;
                if (isThemeMode(mode)) setTheme(mode);
              }}
            >
              {Object.entries(themeLabels).map(([mode, label]) => (
                <MenuItem key={mode} value={mode} sx={{ fontSize: 13 }}>{t(label)}</MenuItem>
              ))}
            </TextField>
            <div className="footer-actions">
              <Button href={API_BASE_URL} target="_blank" rel="noopener noreferrer" size="small" sx={{ px: 1, whiteSpace: 'nowrap' }}>
                {t('openWebApp')}
              </Button>
            </div>
          </footer>
        </main>
      </div>
    </ThemeProvider>
  );
};
