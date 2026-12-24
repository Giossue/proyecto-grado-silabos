import { paths } from '@/lib/routes';

/** Pantalla donde se completa cada paso del checklist «Antes de empezar», por rol. */
export const setupRoutes: Record<string, Record<string, string>> = {
    administrador: {
        faculties: paths.admin.faculties,
        careers: paths.admin.careers,
        accounts: paths.admin.users,
        coordinators: paths.admin.careers,
        template: paths.admin.template,
        documents: paths.admin.supportDocuments,
    },
    coordinador: {
        curriculum: paths.coordination.curriculum,
        scheduled_subjects: paths.coordination.scheduledSubjects,
        teachers: paths.coordination.teachers,
        parallels: paths.coordination.scheduledSubjects,
        documents: paths.coordination.supportDocuments,
    },
};
