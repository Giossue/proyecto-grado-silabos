import { BookOpenCheck, Building2, CalendarRange, ChartNoAxesColumn, CircleDollarSign, ClipboardCheck, CpuAi, FileStack, FileText, FolderOpen, GraduationCap, History, House, Inbox, Library, ListChecks, Mail, ShieldCheck, SlidersHorizontal, UsersRound } from "lucide-react"
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import type { PendingWork } from '@/api/notifications';
import type { Session } from '@/api/session';
import { useCurrentFullPath, useCurrentUrl } from '@/composables/useCurrentUrl';
import { paths } from '@/lib/routes';
import { notificationKeys, pendingWorkQuery } from '@/queries/notifications';
import { useSession } from '@/state/session';
import type { NavItem } from '@/types';

const ROLES_WITH_PENDING = ['docente', 'coordinador', 'bibliotecario', 'administrador'];
const QUEUE_SCREEN: Record<string, string> = { docente: paths.teacher.syllabi, coordinador: paths.coordination.reviews, bibliotecario: paths.library.reviews };
const DOCUMENTS_SCREEN: Record<string, string> = { coordinador: paths.coordination.supportDocuments, administrador: paths.admin.supportDocuments };

/** El punto rojo va en la pantalla donde está lo pendiente y en su sección. */
const markPending = (items: NavItem[], href: NavItem['href'] | undefined): NavItem[] =>
    items.map((item) =>
        item.items?.some((child) => child.href === href)
            ? { ...item, pending: true, items: item.items.map((child) => (child.href === href ? { ...child, pending: true } : child)) }
            : !item.items?.length && item.href === href
              ? { ...item, pending: true }
              : item,
    );

export const mainNavItemsFor = (session: Session | null, work: Partial<PendingWork> = {}): NavItem[] => {
    const code = session?.active_role?.code;
    const items = navItemsOf(code);
    if (code === undefined || !ROLES_WITH_PENDING.includes(code)) return items;
    const marked = work.roles?.includes(code) && QUEUE_SCREEN[code] ? markPending(items, QUEUE_SCREEN[code]) : items;

    return work.documents_missing && DOCUMENTS_SCREEN[code] ? markPending(marked, DOCUMENTS_SCREEN[code]) : marked;
};

export const navItemsOf = (code: string | undefined): NavItem[] => {
    return [
        ...(code === 'administrador'
            ? [
                  { title: 'Inicio', href: paths.admin.home, icon: House },
                  { title: 'Periodos académicos', href: paths.admin.convocations, icon: CalendarRange },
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
                  {
                      title: 'Asistente IA',
                      href: paths.admin.assistantSpending,
                      icon: CpuAi,
                      items: [
                          { title: 'Gasto', href: paths.admin.assistantSpending, icon: CircleDollarSign },
                          { title: 'Uso por carrera', href: paths.admin.assistantUsage, icon: GraduationCap },
                          { title: 'Configuración', href: paths.admin.assistantSettings, icon: SlidersHorizontal },
                      ],
                  },
                  { title: 'Avisos por correo', href: paths.admin.emailNotices, icon: Mail },
                  { title: 'Entidades de firma', href: paths.admin.signatureAuthorities, icon: ShieldCheck },
              ]
            : []),
        ...(code === 'coordinador'
            ? [
                  { title: 'Inicio', href: paths.coordination.home, icon: House },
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
                  { title: 'Malla', href: paths.coordination.curriculum, icon: BookOpenCheck },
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
              ]
            : []),
        ...(code === 'docente'
            ? [
                  { title: 'Inicio', href: paths.teacher.home, icon: House },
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
                  { title: 'Inicio', href: paths.library.home, icon: House },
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
    const pending = useQuery({ ...pendingWorkQuery(), enabled: code !== undefined && ROLES_WITH_PENDING.includes(code) });

    // Lo pendiente cambia al enviar, aprobar o firmar: se vuelve a preguntar cada vez que el usuario cambia de pantalla.
    useEffect(() => {
        void queryClient.invalidateQueries({ queryKey: notificationKeys.pending() });
    }, [path, queryClient]);

    return mainNavItemsFor(session, pending.data);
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
