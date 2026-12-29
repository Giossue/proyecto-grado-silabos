import { Inject, Injectable } from "@nestjs/common"
import { facultyLogo, institutionLogo, publicSyllabusImage } from "../../server/configuration/logoRoutes"
import type { AppSession, BridgeDeps } from "../../server/auth/types"
import { templateIndexOf, templateShowOf } from "../../server/configuration/templateBuilder"
import type { SheetBaseStore } from "../../server/configuration/sheetBaseStore"
import { draftDocumentEditorOf, onlyofficeDocument, templateDocumentEditorOf, templateDocumentPdfOf, type DocumentEditorDeps } from "../../server/configuration/templateEditorRoutes"
import { templateExampleCasesOf, templateExamplePdfOf } from "../../server/configuration/templateExampleRoutes"
import { previewTemplateFormOf, saveTemplateDocumentOf, saveTemplateFormOf, templateDocumentOf, templateFormOf, type TemplateDocumentDeps, type TemplateFormDeps } from "../../server/configuration/templateFormRoutes"
import { uploadTemplateLogoOf } from "../../server/configuration/templateLogo"
import { createTemplateOf } from "../../server/configuration/templateProvisioner"
import { templateSchema, type TemplateTarget } from "../../server/configuration/templateReads"
import { requestBody } from "../../server/files/uploads"
import type { StorageWriter } from "../../server/http/storageWriter"
import { uuid7 } from "../../server/http/uuid7"
import type { ProfileRepository } from "../../server/identity/session"
import { AUTH_BRIDGE } from "../auth/auth.tokens"
import { PROFILE_REPOSITORY } from "../auth/identity.tokens"
import { LogosRepository } from "./logos.repository"
import { TemplateFormRepository } from "./template-form.repository"
import { TemplateLocksRepository } from "./template-locks.repository"
import { TemplateProvisionRepository } from "./template-provision.repository"
import { TemplateRepository } from "./template.repository"
import { TEMPLATE_IDS, TEMPLATE_SHEETS, TEMPLATE_STORAGE, type TemplateIds } from "./template.tokens"

@Injectable()
export class TemplateService {
  constructor(
    @Inject(TemplateRepository) private readonly templates: TemplateRepository,
    @Inject(TemplateLocksRepository) private readonly locks: TemplateLocksRepository,
    @Inject(TemplateProvisionRepository) private readonly provision: TemplateProvisionRepository,
    @Inject(LogosRepository) private readonly logos: LogosRepository,
    @Inject(TemplateFormRepository) private readonly forms: TemplateFormRepository,
    @Inject(TEMPLATE_IDS) private readonly ids: TemplateIds,
    @Inject(TEMPLATE_STORAGE) private readonly storage: StorageWriter,
    @Inject(TEMPLATE_SHEETS) private readonly sheets: SheetBaseStore,
    @Inject(AUTH_BRIDGE) private readonly bridge: BridgeDeps,
    @Inject(PROFILE_REPOSITORY) private readonly profiles: ProfileRepository,
  ) {}

  private formDeps(): TemplateFormDeps {
    return { forms: this.forms.store, templateLocked: () => this.provision.store.templateLocked(), bankUses: this.forms.bankUses }
  }

  private documentDeps(): TemplateDocumentDeps {
    return { ...this.formDeps(), storage: this.storage, newObjectId: uuid7, now: () => this.bridge.now(), sheets: this.sheets }
  }

  private editorDeps(): DocumentEditorDeps {
    return { forms: this.forms.store, sheets: this.sheets, profiles: this.profiles, now: () => this.bridge.now() }
  }

  async index(request: Request): Promise<Response> {
    return templateIndexOf(request, await this.templates.template(), { locks: this.locks })
  }

  show(request: Request, target: TemplateTarget): Promise<Response> {
    return templateShowOf(request, target.template, { locks: this.locks })
  }

  create(): Promise<Response> {
    return createTemplateOf({ provision: this.provision.store, newTemplateId: this.ids.newTemplateId })
  }

  async uploadLogo(request: Request): Promise<Response> {
    return uploadTemplateLogoOf(request, await requestBody(request.clone()), { storage: this.storage })
  }

  templateForm(target: TemplateTarget): Promise<Response> {
    return templateFormOf(target.template, this.forms.store, this.storage)
  }

  saveTemplateForm(request: Request, target: TemplateTarget): Promise<Response> {
    return saveTemplateFormOf(request, target.template, this.formDeps())
  }

  previewTemplateForm(request: Request, target: TemplateTarget): Promise<Response> {
    return previewTemplateFormOf(request, target.template)
  }

  templateDocument(target: TemplateTarget): Promise<Response> {
    return templateDocumentOf(target.template, this.documentDeps())
  }

  saveTemplateDocument(request: Request, session: AppSession, target: TemplateTarget): Promise<Response> {
    return saveTemplateDocumentOf(request, session, target.template, this.documentDeps())
  }

  templateDocumentEditor(session: AppSession, target: TemplateTarget): Promise<Response> {
    return templateDocumentEditorOf(session, target.template, this.editorDeps())
  }

  draftDocumentEditor(request: Request, session: AppSession, target: TemplateTarget): Promise<Response> {
    return draftDocumentEditorOf(request, session, target.template, this.editorDeps())
  }

  templateDocumentPdf(target: TemplateTarget): Promise<Response> {
    return templateDocumentPdfOf(target.template, this.documentDeps())
  }

  templateExampleCases(target: TemplateTarget): Promise<Response> {
    return templateExampleCasesOf(target.template, this.documentDeps())
  }

  templateExamplePdf(request: Request, target: TemplateTarget): Promise<Response> {
    return templateExamplePdfOf(request, target.template, this.documentDeps())
  }

  onlyofficeDocument(request: Request): Promise<Response> {
    return onlyofficeDocument(request, { ...this.documentDeps(), templates: this.templates })
  }

  schema(request: Request): Promise<Response> {
    return templateSchema(request)
  }

  institutionLogo(request: Request): Promise<Response> {
    return institutionLogo(request)
  }

  facultyLogo(request: Request, facultyId: string): Promise<Response> {
    return facultyLogo(request, facultyId, { store: this.logos })
  }

  syllabusImage(request: Request, file: string): Promise<Response> {
    return publicSyllabusImage(request, file)
  }
}
