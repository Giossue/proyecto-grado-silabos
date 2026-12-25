import { Inject, Injectable } from "@nestjs/common"
import type { LibrarySort, ListSort } from "@silabos/shared/schemas/listSort"
import { PrismaService } from "../../prisma/prisma.service"
import { createLibraryReviewRepository } from "../../server/library/reviewQueries"
import type { ApprovedSyllabi } from "../../server/syllabus/approvedSyllabi"
import type { FilterTable, LibraryReviewRepository, PastCareer, PastPeriod, ReviewFilters, ReviewRow, SyllabusSummary } from "../../server/library/reviews"

@Injectable()
export class LibraryReviewsRepository implements LibraryReviewRepository {
  private readonly reviews: LibraryReviewRepository

  constructor(@Inject(PrismaService) prisma: PrismaService) {
    this.reviews = createLibraryReviewRepository(prisma)
  }

  page(filters: ReviewFilters, page: number, perPage: number, sort: ListSort<LibrarySort> = null): Promise<{ total: number; items: ReviewRow[] }> {
    return this.reviews.page(filters, page, perPage, sort)
  }

  approved(filters: ReviewFilters): Promise<ApprovedSyllabi> {
    return this.reviews.approved(filters)
  }

  summaries(ids: string[]): Promise<Map<string, SyllabusSummary>> {
    return this.reviews.summaries(ids)
  }

  userNames(ids: string[]): Promise<Map<string, string>> {
    return this.reviews.userNames(ids)
  }

  faculties(): Promise<{ id: string; name: string }[]> {
    return this.reviews.faculties()
  }

  pastPeriods(): Promise<PastPeriod[]> {
    return this.reviews.pastPeriods()
  }

  pastCareers(periodId: string, handledBy: string | null): Promise<PastCareer[]> {
    return this.reviews.pastCareers(periodId, handledBy)
  }

  existing(table: FilterTable, ids: string[]): Promise<number> {
    return this.reviews.existing(table, ids)
  }
}
