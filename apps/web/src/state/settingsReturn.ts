import { signal } from '@/lib/signal';
import { pathOf } from '@/lib/routeTable';
import { routeRegistry } from '@/lib/routes';

const settingsPaths = new Set(routeRegistry.filter((route) => route.shortcut === 'settings' || route.name.endsWith('-settings')).map((route) => route.path));

export const settingsReturn = signal<string | null>(null);

export const trackSettingsReturn = (to: string, from: string | null): void => {
  if (from !== null && settingsPaths.has(pathOf(to)) && !settingsPaths.has(pathOf(from))) settingsReturn.value = from;
};
