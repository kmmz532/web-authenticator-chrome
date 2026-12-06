import { useMemo, useState } from 'react';
import { Box, InputAdornment, Tab, Tabs, TextField, Typography } from '@mui/material';
import { useGlobalTimer } from '@web-authenticator/web/hooks/useGlobalTimer';
import { SearchOutlined } from '@web-authenticator/web/lib/materialIcons';
import type { SecretEntry } from '@web-authenticator/core/types';
import { CodeItem } from './CodeItem';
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
  autoFocus?: boolean;
};

/** 一覧の1行（所属するVaultの情報を付加する） */
type Row = { key: string; secret: SecretEntry; sectionId: string; vaultName?: string };

/** カテゴリタブの「すべて」 */
const ALL_FOLDERS = 'all';

/** Web版と同じ検索（#で始まる場合はタグで絞り込む） */
function matches(secret: SecretEntry, query: string): boolean {
  const tagMatch = query.match(/#(\S+)/);
  if (tagMatch) return (secret.tags ?? []).some((tag) => tag.toLowerCase().includes(tagMatch[1]));
  return [secret.issuer, secret.accountName, ...(secret.tags ?? [])].some((value) => value?.toLowerCase().includes(query));
}

export const CodeList = ({ sections, vaultMissing, busy, onAdvanceCounter, autoFocus = true }: Props) => {
  const [query, setQuery] = useState('');
  const [folder, setFolder] = useState(ALL_FOLDERS);
  const { remaining, progress, step } = useGlobalTimer();

  const rows = useMemo<Row[]>(() => sections.flatMap((section) => section.secrets.map((secret) => ({
    key: `${section.id}:${secret.id}`,
    secret,
    sectionId: section.id,
    vaultName: section.title ?? undefined,
  }))), [sections]);

  const folders = useMemo(() => Array.from(new Set(rows.flatMap(({ secret }) => secret.folder ? [secret.folder] : []))), [rows]);
  const selectedFolder = folders.includes(folder) ? folder : ALL_FOLDERS;

  // Web版と同じく、発行者名順に並べ、お気に入りを先頭にまとめる
  const { pinned, others } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const result = rows
      .filter(({ secret }) => (selectedFolder === ALL_FOLDERS || secret.folder === selectedFolder) && (!q || matches(secret, q)))
      .sort((a, b) => (a.secret.issuer ?? '').toLowerCase().localeCompare((b.secret.issuer ?? '').toLowerCase()));
    return {
      pinned: result.filter(({ secret }) => secret.isFavorite),
      others: result.filter(({ secret }) => !secret.isFavorite),
    };
  }, [rows, query, selectedFolder]);

  if (rows.length === 0) {
    return <p className="muted center">{vaultMissing ? t('noVaultOnServer') : t('noSecrets')}</p>;
  }

  const expiring = remaining <= 5;
  const renderRows = (list: Row[]) => (
    <Box component="ul" sx={{ m: 0, p: 0 }}>
      {list.map(({ key, secret, sectionId, vaultName }) => (
        <CodeItem
          key={key}
          secret={secret}
          vaultName={vaultName}
          step={step}
          remaining={remaining}
          progress={progress}
          expiring={expiring}
          busy={busy}
          onAdvanceCounter={sectionId === 'personal' ? onAdvanceCounter : undefined}
        />
      ))}
    </Box>
  );

  return (
    <>
      <TextField
        type="search"
        size="small"
        fullWidth
        placeholder={t('search')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoFocus={autoFocus}
        slotProps={{
          htmlInput: { 'aria-label': t('search') },
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchOutlined sx={{ color: 'text.secondary', fontSize: 18 }} />
              </InputAdornment>
            ),
          },
        }}
        sx={{ '& .MuiOutlinedInput-root': { borderRadius: 1, background: 'var(--mui-palette-background-paper)' }, '& .MuiInputBase-input': { py: 0.75 } }}
      />
      {folders.length > 0 && (
        <Tabs
          value={selectedFolder}
          onChange={(_, value: string) => setFolder(value)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ minHeight: 32, '& .MuiTab-root': { minHeight: 32, minWidth: 0, px: 1.5, textTransform: 'none', py: 0, fontSize: 13 } }}
        >
          <Tab label={t('allFolders')} value={ALL_FOLDERS} />
          {folders.map((name) => <Tab key={name} label={name} value={name} />)}
        </Tabs>
      )}
      {pinned.length === 0 && others.length === 0 ? (
        <p className="muted center">{t('noResults')}</p>
      ) : (
        <div className="sections">
          {pinned.length > 0 && (
            <section>
              <Typography variant="caption" component="h2" sx={{ color: 'text.secondary', ml: 1, mb: 0.5, display: 'block', fontWeight: 600, letterSpacing: 1 }}>
                {t('pinnedFavorites')}
              </Typography>
              {renderRows(pinned)}
            </section>
          )}
          {others.length > 0 && renderRows(others)}
        </div>
      )}
    </>
  );
};
