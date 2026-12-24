import { BookOpenCheck, Building2, CalendarRange, ChartNoAxesColumn, CircleDollarSign, ClipboardCheck, CpuAi, FileStack, FileText, FolderOpen, GraduationCap, History, Inbox, Library, ListChecks, Mail, MessagesSquare, SlidersHorizontal, UsersRound } from "lucide-react"
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import type { Session } from '@/api/session';
import { useCurrentFullPath, useCurrentUrl } from '@/composables/useCurrentUrl';
import { paths } from '@/lib/routes';
import { notificationKeys, pendingRolesQuery } from '@/queries/notifications';
import { useSession } from '@/state/session';
import type { NavItem } from '@/types';

const ROLES_WITH_PENDING = ['docente', 'coordinador', 'bibliotecario'];

/** El punto rojo va en la sección donde está lo pendiente (la primera de cada rol) y en su primera pantalla: la cola o la lista vigente. */
const markPending = ([first, ...rest]: NavItem[]): NavItem[] =>
    first === undefined ? [] : [{ ...first, pending: true, items: first.items?.map((child, index) => (index === 0 ? { ...child, pending: true } : child)) }, ...rest];

export const mainNavItemsFor = (session: Session | null, pendingRoles: string[] = []): NavItem[] => {
    const code = session?.active_role?.code;
    const items = navItemsOf(code);

    return code !== undefined && ROLES_WITH_PENDING.includes(code) && pendingRoles.includes(code) ? markPending(items) : items;
};

export const navItemsOf = (code: string | undefined): NavItem[] => {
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
                  { title: 'Documentos de apoyo', href: paths.admin.supportDocuments, icon: FileText },
                  { title: 'Periodos académicos', href: paths.admin.convocations, icon: CalendarRange },
                  {
                      title: 'Asistente IA',
                      href: paths.admin.assistantSpending,
                      icon: CpuAi,
                      items: [
                          { title: 'Gasto', href: paths.admin.assistantSpending, icon: CircleDollarSign },
                          { title: 'Chats', href: paths.admin.assistantChats, icon: MessagesSquare },
                          { title: 'Configuración', href: paths.admin.assistantSettings, icon: SlidersHorizontal },
                      ],
                  },
                  { title: 'Avisos por correo', href: paths.admin.emailNotices, icon: Mail },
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
                          { title: 'Vigentes', href: paths.teacher.syllabi, icon: CalendarRange },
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
    const { session } = useSession();
    const queryClient = useQueryClient();
    const path = useCurrentFullPath();
    const code = session?.active_role?.code;
    const pending = useQuery({ ...pendingRolesQuery(), enabled: code !== undefined && ROLES_WITH_PENDING.includes(code) });

    // Lo pendiente cambia al enviar, aprobar o firmar: se vuelve a preguntar cada vez que el usuario cambia de pantalla.
    useEffect(() => {
        void queryClient.invalidateQueries({ queryKey: notificationKeys.pending() });
    }, [path, queryClient]);

    return mainNavItemsFor(session, pending.data ?? []);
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
