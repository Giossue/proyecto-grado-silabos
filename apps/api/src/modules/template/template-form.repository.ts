import { Inject, Injectable } from "@nestjs/common"
import { PrismaService } from "../../prisma/prisma.service"
import { optionBankUsesOn, type BankUse } from "../../server/academic/optionBankImpact"
import { createTemplateFormStore, type TemplateFormStore } from "../../server/configuration/templateFormStore"

@Injectable()
export class TemplateFormRepository {
  readonly store: TemplateFormStore
  readonly bankUses: (targets: readonly string[]) => Promise<BankUse[]>

  constructor(@Inject(PrismaService) prisma: PrismaService) {
    this.store = createTemplateFormStore(prisma)
    this.bankUses = (targets) => optionBankUsesOn(prisma, targets)
  }
}
