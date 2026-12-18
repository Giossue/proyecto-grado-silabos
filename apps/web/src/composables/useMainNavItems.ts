import { BookOpenCheck, Building2, CalendarRange, ChartNoAxesColumn, ClipboardCheck, FileStack, FileText, FolderOpen, GraduationCap, History, Inbox, Library, ListChecks, UsersRound } from "lucide-react"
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
                  {
                      title: 'Facultades y carreras',
                      href: paths.admin.faculties,
                      icon: Building2,
                      items: [
                          { title: 'Facultades', href: paths.admin.faculties, icon: Building2 },
                          { title: 'Carreras', href: paths.admin.careers, icon: GraduationCap },
                      ],
                  },
                  { title: 'Usuarios y roles', href: paths.admin.users, icon: UsersRound },
                  { title: 'Plantilla de sílabo', href: paths.admin.template, icon: FileStack },
                  { title: 'Periodos académicos', href: paths.admin.convocations, icon: CalendarRange },
              ]
            : []),
        ...(code === 'coordinador'
            ? [
                  {
                      title: 'Revisión de sílabos',
                      href: paths.coordination.reviews,
                      icon: ClipboardCheck,
                      items: [
                          { title: 'Cola de revisión', href: paths.coordination.reviews, icon: Inbox },
                          { title: 'Seguimiento', href: paths.coordination.tracking, icon: ChartNoAxesColumn },
                          { title: 'Historial', href: paths.coordination.periodHistory, icon: History },
                      ],
                  },
                  { title: 'Materias y asignaciones', href: paths.coordination.scheduledSubjects, icon: Building2 },
                  { title: 'Docentes', href: paths.coordination.teachers, icon: UsersRound },
                  {
                      title: 'Proyecto de carrera',
                      href: paths.coordination.careerProject,
                      icon: FolderOpen,
                      items: [
                          { title: 'Banco de opciones', href: paths.coordination.careerProject, icon: ListChecks },
                          { title: 'Documentos de apoyo', href: paths.coordination.supportDocuments, icon: FileText },
                      ],
                  },
                  { title: 'Malla', href: paths.coordination.curriculum, icon: BookOpenCheck },
              ]
            : []),
        ...(code === 'docente'
            ? [
                  {
                      title: 'Mis sílabos',
                      href: paths.teacher.syllabi,
                      icon: BookOpenCheck,
                      items: [
                          { title: 'Período actual', href: paths.teacher.syllabi, icon: CalendarRange },
                          { title: 'Historial', href: paths.teacher.history, icon: History },
                      ],
                  },
              ]
            : []),
        ...(code === 'bibliotecario'
            ? [
                  {
                      title: 'Revisiones',
                      href: paths.library.reviews,
                      icon: Library,
                      items: [
                          { title: 'Cola de revisión', href: paths.library.reviews, icon: Inbox },
                          { title: 'Historial', href: paths.library.history, icon: History },
                      ],
                  },
              ]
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
