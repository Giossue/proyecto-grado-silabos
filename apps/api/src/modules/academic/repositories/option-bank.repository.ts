import { Inject, Injectable } from "@nestjs/common"
import type { NamedOptionEntry, OptionSubject } from "@silabos/shared/lib/optionBank"
import { TRANSACTION_OPTIONS } from "../../../prisma/db"
import { PrismaService } from "../../../prisma/prisma.service"
import type { OptionBankInput, OptionBankStore } from "../../../server/academic/optionBank"
import { careerSubjects, deleteOptionBankRow, insertOptionBankEntry, optionBankCareer, optionBankFor, updateOptionBankRow } from "../../../server/academic/optionBankStore"
import { AcademicStructurePrismaRepository } from "./academic-structure.repository"

@Injectable()
export class OptionBankPrismaRepository implements OptionBankStore {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AcademicStructurePrismaRepository) private readonly structure: AcademicStructurePrismaRepository,
  ) {}

  async careerActive(careerId: string): Promise<boolean> {
    return (await this.structure.activeCareer(careerId)) !== null
  }

  forCareer(careerId: string): Promise<NamedOptionEntry[]> {
    return optionBankFor(this.prisma, careerId)
  }

  subjects(careerId: string): Promise<OptionSubject[]> {
    return careerSubjects(this.prisma, careerId)
  }

  optionCareer(optionId: string): Promise<string | null> {
    return optionBankCareer(this.prisma, optionId)
  }

  insert(optionId: string, careerId: string, input: OptionBankInput): Promise<NamedOptionEntry> {
    return insertOptionBankEntry(this.prisma, optionId, careerId, input)
  }

  update(optionId: string, input: OptionBankInput, edited: string | null): Promise<NamedOptionEntry | "changed" | null> {
    return this.prisma.$transaction((tx) => updateOptionBankRow(tx, optionId, input, edited), TRANSACTION_OPTIONS)
  }

  async remove(optionId: string): Promise<void> {
    await deleteOptionBankRow(this.prisma, optionId)
  }
}
