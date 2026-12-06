/** chrome.i18n のメッセージを取得する（public/_locales に定義する） */
type LocaleMessages = Record<string, {
  message: string;
  placeholders?: Record<string, { content: string }>;
}>;

let localeMessagesOverride: LocaleMessages | undefined;

export function setLocaleMessagesOverride(messages: LocaleMessages): void {
  localeMessagesOverride = messages;
}

export function t(key: string, substitutions?: string | string[]): string {
  const definition = localeMessagesOverride?.[key];
  if (definition) {
    const values = typeof substitutions === 'string' ? [substitutions] : substitutions ?? [];
    const placeholders = Object.fromEntries(
      Object.entries(definition.placeholders ?? {}).map(([name, value]) => {
        const index = Number(value.content.match(/^\$(\d+)\$$/)?.[1] ?? 1) - 1;
        return [name.toUpperCase(), values[index]];
      }),
    );
    return definition.message.replace(/\$([A-Z0-9_]+)\$|\$(\d+)/g, (match, name: string | undefined, index: string | undefined) => {
      const value = name ? placeholders[name] : values[Number(index) - 1];
      return value ?? match;
    });
  }
  return chrome.i18n.getMessage(key, substitutions) || key;
}
