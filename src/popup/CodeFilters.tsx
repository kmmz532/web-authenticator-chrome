import { t } from './i18n';

export const CodeFilters = ({ folders, folder, setFolder, favorites, setFavorites, showHidden, setShowHidden, hasHidden }: {
  folders: string[];
  folder: string;
  setFolder: (value: string) => void;
  favorites: boolean;
  setFavorites: (value: boolean) => void;
  showHidden: boolean;
  setShowHidden: (value: boolean) => void;
  hasHidden: boolean;
}) => (
  <div className="filters">
    {folders.length > 0 && (
      <select aria-label={t('folder')} value={folder} onChange={(event) => setFolder(event.target.value)}>
        <option value="">{t('allFolders')}</option>
        {folders.map((name) => <option key={name} value={name}>{name}</option>)}
      </select>
    )}
    <label><input type="checkbox" checked={favorites} onChange={(event) => setFavorites(event.target.checked)} /> {t('favoritesOnly')}</label>
    {hasHidden && (
      <label><input type="checkbox" checked={showHidden} onChange={(event) => setShowHidden(event.target.checked)} /> {t('showHidden')}</label>
    )}
  </div>
);
