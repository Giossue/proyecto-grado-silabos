import { api, apiBlob } from '@/api/client';

export type PublicPeriod = { code: string; ends_on: string };

export type PublicCareer = { id: string; name: string; faculty: string; syllabi: number };

export type PublicSyllabus = { id: string; subject: string; code: string; cycle: number; parallel: string; shift: string | null };

export const getPublicCareers = () => api<{ period: PublicPeriod | null; careers: PublicCareer[] }>('/public/syllabi/careers');

export const getPublicCareerSyllabi = (career: string) => api<{ period: PublicPeriod; career: string; syllabi: PublicSyllabus[] }>(`/public/syllabi/careers/${encodeURIComponent(career)}`);

export const getPublicSyllabusPdf = (syllabus: string) => apiBlob(`/public/syllabi/${encodeURIComponent(syllabus)}/pdf`);
