import { api, apiBlob } from '@/api/client';

export type PublicPeriod = { code: string; ends_on: string };

export type PublicCareer = { id: string; name: string; syllabi: number };

export type PublicFaculty = { id: string; name: string; logo: string | null; careers: PublicCareer[] };

export type PublicSubject = { key: string; syllabus: string | null; subject: string; code: string; cycle: number; parallel: string | null; shift: string | null };

export type PublicCareerSubjects = { period: PublicPeriod | null; career: string; faculty: string; logo: string | null; subjects: PublicSubject[] };

export const getPublicFaculties = () => api<{ period: PublicPeriod | null; faculties: PublicFaculty[] }>('/public/syllabi/careers');

export const getPublicCareerSubjects = (career: string) => api<PublicCareerSubjects>(`/public/syllabi/careers/${encodeURIComponent(career)}`);

export const getPublicSyllabusPdf = (syllabus: string) => apiBlob(`/public/syllabi/${encodeURIComponent(syllabus)}/pdf`);
