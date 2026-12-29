import { DEBUG_PARAM_SPECS, type DebugParamSpec } from './debugParams';

/**
 * The options a player sets once in Settings (menus plan D4), names in
 * `DEBUG_PARAM_SPECS`: graphics, then feel, then controls. Everything else
 * stays in the dev panel.
 */
export const SETTING_NAMES: readonly string[] = [
  'quality',
  'res',
  'shadows',
  'bloom',
  'silhouette',
  'look',
  'battle',
  'shake',
  'hitstop',
  'assist',
  'pad',
  'view',
];

/** Where they are kept (localStorage). */
export const SETTINGS_KEY = 'hardpoint.settings';

export type Settings = Readonly<Record<string, string>>;

/** The values a setting may take: a toggle's on and off, a choice's options. */
export function settingValues(
  name: string,
  specs: readonly DebugParamSpec[] = DEBUG_PARAM_SPECS,
): string[] {
  const spec = specs.find((candidate) => candidate.name === name);
  if (spec?.kind === 'toggle') {
    return ['on', 'off'];
  }
  return spec?.kind === 'choice' ? spec.options.filter((option) => option !== '') : [];
}

/** What was saved, read back: only settings, each with a value it may take. */
export function parseSettings(text: string | null): Settings {
  if (text === null) {
    return {};
  }
  try {
    const data: unknown = JSON.parse(text);
    if (typeof data !== 'object' || data === null) {
      return {};
    }
    const saved = data as Record<string, unknown>;
    return Object.fromEntries(
      SETTING_NAMES.flatMap((name) => {
        const value = saved[name];
        return typeof value === 'string' && settingValues(name).includes(value)
          ? [[name, value]]
          : [];
      }),
    );
  } catch {
    return {};
  }
}

export function serializeSettings(settings: Settings): string {
  return JSON.stringify(settings);
}

/**
 * The page's query with the saved settings added: an option the URL sets
 * itself wins (the dev panel, a shared link); a setting at its default adds
 * nothing.
 */
export function withSettings(search: string, settings: Settings): string {
  const params = new URLSearchParams(search);
  for (const name of SETTING_NAMES) {
    const value = settings[name];
    if (value !== undefined && !params.has(name)) {
      params.set(name, value);
    }
  }
  const query = params.toString();
  return query === '' ? '' : `?${query}`;
}
