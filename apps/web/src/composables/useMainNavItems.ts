import { IconChecklist, IconBuilding, IconCalendarWeek, IconClipboardCheck, IconFiles, IconFileText, IconFolderOpen, IconBooks, IconUsers } from "@tabler/icons-react"
import type { Session } from '@/api/session';
import { useCurrentUrl } from '@/composables/useCurrentUrl';
import { paths } from '@/lib/routes';
import { useSession } from '@/state/session';
import type { NavItem } from '@/types';

export const mainNavItemsFor = (session: Session | null): NavItem[] => {
    const code = session?.active_role?.code;

    return [
        ...(code === 'administrador'
            ? [
                  { title: 'Facultades y carreras', href: paths.admin.academic, activeUrls: [paths.admin.careers], icon: IconBuilding },
                  { title: 'Usuarios y roles', href: paths.admin.users, icon: IconUsers },
                  { title: 'Plantilla', href: paths.admin.template, icon: IconFiles },
                  { title: 'Periodos académicos', href: paths.admin.convocations, icon: IconCalendarWeek },
              ]
            : []),
        ...(code === 'coordinador'
            ? [
                  { title: 'Revisión', href: paths.coordination.reviews, icon: IconClipboardCheck },
                  { title: 'Materias y asignaciones', href: paths.coordination.scheduledSubjects, icon: IconBuilding },
                  { title: 'Docentes', href: paths.coordination.teachers, icon: IconUsers },
                  { title: 'Proyecto de carrera', href: paths.coordination.careerProject, icon: IconFolderOpen },
                  { title: 'Malla', href: paths.coordination.curriculum, icon: IconChecklist },
              ]
            : []),
        ...(code === 'docente'
            ? [
                  { title: 'Mis sílabos', href: paths.teacher.syllabi, icon: IconChecklist },
                  { title: 'Documentos de apoyo', href: paths.teacher.supportDocuments, icon: IconFileText },
              ]
            : []),
        ...(code === 'bibliotecario'
            ? [{ title: 'Revisiones de biblioteca', href: paths.library.reviews, icon: IconBooks }]
            : []),
    ];
};

export function useMainNavItems(): NavItem[] {
    return mainNavItemsFor(useSession().session);
}

export function useActiveNavItem(): NavItem | null {
    const items = useMainNavItems();
    const { isCurrentOrParentUrl } = useCurrentUrl();
    for (const item of items) {
        const child = item.items?.find((c) => isCurrentOrParentUrl(c.href));
        if (child) return { ...child, icon: child.icon ?? item.icon };
        if ([item.href, ...(item.activeUrls ?? [])].some((url) => isCurrentOrParentUrl(url))) return item;
    }
    return null;
}
