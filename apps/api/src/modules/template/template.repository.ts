import { Inject, Injectable } from "@nestjs/common"
import { PrismaService } from "../../prisma/prisma.service"
import type { SyllabusTemplate } from "../../server/configuration/templatePresentation"
import { loadBuilderTemplate, type TemplateStore } from "../../server/shared/templateStore"

@Injectable()
export class TemplateRepository implements TemplateStore {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  template(): Promise<SyllabusTemplate | null> {
    return loadBuilderTemplate(this.prisma)
  }
}
