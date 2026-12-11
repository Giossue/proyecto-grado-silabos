import { Inject, Injectable } from "@nestjs/common"
import type { SessionPreloader } from "../../common/decorators/authenticated.options"
import type { SessionRequest } from "../../common/http/session-request"
import { MODELS } from "../../server/http/models"
import { modelNotFound } from "../../server/http/router"
import { findTemplate, type TemplateTarget } from "../../server/configuration/templateReads"
import { TemplateRepository } from "./template.repository"

@Injectable()
export class TemplatePreloader implements SessionPreloader {
  constructor(@Inject(TemplateRepository) private readonly templates: TemplateRepository) {}

  async load(_request: Request, _user: unknown, http: SessionRequest): Promise<Response | null> {
    const id = String(http.params.template ?? "")
    const template = await findTemplate(id, this.templates)
    if (template === null) return modelNotFound(MODELS.template, id)
    http.preloaded = { template } satisfies TemplateTarget
    return null
  }
}
