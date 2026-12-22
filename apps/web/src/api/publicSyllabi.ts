import { api } from '@/api/client';

export type PublicPeriod = { code: string; ends_on: string };

export type PublicCareer = { id: string; name: string; syllabi: number };

export type PublicFaculty = { id: string; name: string; logo: string | null; careers: PublicCareer[] };

export type PublicCurriculum = { id: string; code: string; modality: string };

export type PublicSubject = { curriculum: string; key: string; syllabus: string | null; subject: string; code: string; cycle: number; parallel: string | null; shift: string | null };

export type PublicCareerSubjects = { period: PublicPeriod | null; career: string; faculty: string; faculty_id: string; logo: string | null; curricula: PublicCurriculum[]; subjects: PublicSubject[] };

export const getPublicFaculties = () => api<{ period: PublicPeriod | null; faculties: PublicFaculty[] }>('/public/syllabi/careers');

export const getPublicCareerSubjects = (career: string) => api<PublicCareerSubjects>(`/public/syllabi/careers/${encodeURIComponent(career)}`);

export const publicSyllabusPdfAddress = (syllabus: string): string => `/api/v1/public/syllabi/${encodeURIComponent(syllabus)}/pdf`;
