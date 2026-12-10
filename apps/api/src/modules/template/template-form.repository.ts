import { Inject, Injectable } from "@nestjs/common"
import { PrismaService } from "../../prisma/prisma.service"
import { createTemplateFormStore, type TemplateFormStore } from "../../server/configuration/templateFormStore"

@Injectable()
export class TemplateFormRepository {
  readonly store: TemplateFormStore

  constructor(@Inject(PrismaService) prisma: PrismaService) {
    this.store = createTemplateFormStore(prisma)
  }
}
