import type { Session } from '@/api/session';
import { useCurrentFullPath } from '@/composables/useCurrentUrl';
import { pathOf } from '@/lib/routeTable';
import { paths } from '@/lib/routes';
import { useSession } from '@/state/session';

export const ROLES_WITHOUT_SIDEBAR: readonly string[] = ['docente', 'bibliotecario'];

const SETTINGS_PATHS: readonly string[] = [paths.configuration.settings, paths.admin.settings, paths.coordination.settings, paths.teacher.settings, paths.library.settings];

export const showsSidebarFor = (session: Session | null, path = ''): boolean =>
    !ROLES_WITHOUT_SIDEBAR.includes(session?.active_role?.code ?? '') || SETTINGS_PATHS.includes(pathOf(path));

export function useShowsSidebar(): boolean {
    return showsSidebarFor(useSession().session, useCurrentFullPath());
}
