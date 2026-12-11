import { Inject, Injectable } from "@nestjs/common"
import { facultyLogo, institutionLogo, publicSyllabusImage } from "../../server/configuration/logoRoutes"
import { saveAiReadPermissionOf, showAiReadPermissionsOf } from "../../server/ai/readPermissionRoutes"
import type { AppSession, BridgeDeps } from "../../server/auth/types"
import { templateIndexOf, templateShowOf } from "../../server/configuration/templateBuilder"
import { checkTemplateDraftOf, previewTemplateDraftOf, templateDraftImpactOf } from "../../server/configuration/templateDrafts"
import { onlyofficeDocument, templateDocumentEditorOf, templateDocumentPdfOf, uploadedDocumentPdfOf } from "../../server/configuration/templateEditorRoutes"
import { previewTemplateFormOf, saveTemplateDocumentOf, saveTemplateFormOf, templateDocumentOf, templateFormOf, type TemplateDocumentDeps, type TemplateFormDeps } from "../../server/configuration/templateFormRoutes"
import { uploadTemplateLogoOf } from "../../server/configuration/templateLogo"
import { clearTemplateOf, createTemplateOf, formatTemplateOf, importTemplateJsonOf, type ProvisionWriteDeps } from "../../server/configuration/templateProvisioner"
import { exportTemplateJsonOf, teacherPreviewOf, templateSchema } from "../../server/configuration/templateReads"
import {
  destroyFieldOf,
  destroySectionOf,
  reorderFieldsOf,
  reorderSectionsOf,
  storeFieldOf,
  storeSectionOf,
  updateFieldOf,
  updateSectionOf,
  type StructureTarget,
  type StructureWriteDeps,
} from "../../server/configuration/templateStructure"
import { requestBody } from "../../server/files/uploads"
import type { PhpArray } from "../../server/http/input"
import type { StorageWriter } from "../../server/http/storageWriter"
import { uuid7 } from "../../server/http/uuid7"
import type { ProfileRepository } from "../../server/identity/session"
import { AUTH_BRIDGE } from "../auth/auth.tokens"
import { PROFILE_REPOSITORY } from "../auth/identity.tokens"
import { AiPermissionsRepository } from "./ai-permissions.repository"
import { LogosRepository } from "./logos.repository"
import { TemplateFormRepository } from "./template-form.repository"
import { TemplateLocksRepository } from "./template-locks.repository"
import { TemplateProvisionRepository } from "./template-provision.repository"
import { TemplateRehearsalRepository } from "./template-rehearsal.repository"
import { TemplateStructureRepository } from "./template-structure.repository"
import { TemplateRepository } from "./template.repository"
import { TEMPLATE_IDS, TEMPLATE_STORAGE, type TemplateIds } from "./template.tokens"

@Injectable()
export class TemplateService {
  constructor(
    @Inject(TemplateRepository) private readonly templates: TemplateRepository,
    @Inject(TemplateLocksRepository) private readonly locks: TemplateLocksRepository,
    @Inject(TemplateStructureRepository) private readonly structure: TemplateStructureRepository,
    @Inject(TemplateProvisionRepository) private readonly provision: TemplateProvisionRepository,
    @Inject(TemplateRehearsalRepository) private readonly rehearsal: TemplateRehearsalRepository,
    @Inject(LogosRepository) private readonly logos: LogosRepository,
    @Inject(AiPermissionsRepository) private readonly aiPermissions: AiPermissionsRepository,
    @Inject(TemplateFormRepository) private readonly forms: TemplateFormRepository,
    @Inject(TEMPLATE_IDS) private readonly ids: TemplateIds,
    @Inject(TEMPLATE_STORAGE) private readonly storage: StorageWriter,
    @Inject(AUTH_BRIDGE) private readonly bridge: BridgeDeps,
    @Inject(PROFILE_REPOSITORY) private readonly profiles: ProfileRepository,
  ) {}

  private structureDeps(): StructureWriteDeps {
    return { structure: this.structure.store, newId: this.ids.newBlockId, newFieldId: this.ids.newFieldId }
  }

  private provisionDeps(): ProvisionWriteDeps {
    return { bridge: this.bridge, provision: this.provision.store, ...this.ids }
  }

  private formDeps(): TemplateFormDeps {
    return { forms: this.forms.store, templateLocked: () => this.provision.store.templateLocked() }
  }

  private documentDeps(): TemplateDocumentDeps {
    return { ...this.formDeps(), storage: this.storage, newObjectId: uuid7, now: () => this.bridge.now() }
  }

  async index(request: Request): Promise<Response> {
    return templateIndexOf(request, await this.templates.template(), { locks: this.locks })
  }

  show(request: Request, target: StructureTarget): Promise<Response> {
    return templateShowOf(request, target.template, { locks: this.locks })
  }

  teacherPreview(target: StructureTarget): Response {
    return teacherPreviewOf(target.template)
  }

  exportJson(request: Request, target: StructureTarget): Response {
    return exportTemplateJsonOf(request, target.template)
  }

  create(request: Request, input: PhpArray): Promise<Response> {
    return createTemplateOf(request, input, this.provisionDeps())
  }

  importJson(request: Request, input: PhpArray, target: StructureTarget): Promise<Response> {
    return importTemplateJsonOf(request, input, target.template, this.provisionDeps())
  }

  format(request: Request, target: StructureTarget): Promise<Response> {
    return formatTemplateOf(request, target.template, this.provisionDeps())
  }

  clear(request: Request, target: StructureTarget): Promise<Response> {
    return clearTemplateOf(request, target.template, this.provisionDeps())
  }

  async uploadLogo(request: Request): Promise<Response> {
    return uploadTemplateLogoOf(request, await requestBody(request.clone()), { storage: this.storage })
  }

  checkDraft(input: PhpArray, target: StructureTarget): Promise<Response> {
    return checkTemplateDraftOf(input, target.template)
  }

  previewDraft(input: PhpArray, target: StructureTarget): Promise<Response> {
    return previewTemplateDraftOf(input, target.template, this.rehearsal)
  }

  draftImpact(input: PhpArray, target: StructureTarget): Promise<Response> {
    return templateDraftImpactOf(input, target.template, this.rehearsal)
  }

  storeSection(input: PhpArray, target: StructureTarget): Promise<Response> {
    return storeSectionOf(input, target, this.structureDeps())
  }

  updateSection(input: PhpArray, target: StructureTarget, sectionId: string): Promise<Response> {
    return updateSectionOf(input, target, this.structureDeps(), sectionId)
  }

  reorderSections(input: PhpArray, target: StructureTarget): Promise<Response> {
    return reorderSectionsOf(input, target, this.structureDeps())
  }

  destroySection(target: StructureTarget, sectionId: string): Promise<Response> {
    return destroySectionOf(target, this.structureDeps(), sectionId)
  }

  storeField(input: PhpArray, target: StructureTarget, sectionId: string): Promise<Response> {
    return storeFieldOf(input, target, this.structureDeps(), sectionId)
  }

  updateField(input: PhpArray, target: StructureTarget): Promise<Response> {
    return updateFieldOf(input, target, this.structureDeps())
  }

  reorderFields(input: PhpArray, target: StructureTarget, sectionId: string): Promise<Response> {
    return reorderFieldsOf(input, target, this.structureDeps(), sectionId)
  }

  destroyField(target: StructureTarget): Promise<Response> {
    return destroyFieldOf(target, this.structureDeps())
  }

  aiReadPermissions(session: AppSession, target: StructureTarget): Promise<Response> {
    return showAiReadPermissionsOf(session, target.template, this.aiPermissions.store)
  }

  saveAiReadPermission(session: AppSession, input: PhpArray, target: StructureTarget, fieldId: string): Promise<Response> {
    return saveAiReadPermissionOf(session, input, target.template, fieldId, this.aiPermissions.store)
  }

  templateForm(target: StructureTarget): Promise<Response> {
    return templateFormOf(target.template, this.forms.store)
  }

  saveTemplateForm(request: Request, target: StructureTarget): Promise<Response> {
    return saveTemplateFormOf(request, target.template, this.formDeps())
  }

  previewTemplateForm(request: Request, target: StructureTarget): Promise<Response> {
    return previewTemplateFormOf(request, target.template)
  }

  templateDocument(target: StructureTarget): Promise<Response> {
    return templateDocumentOf(target.template, this.documentDeps())
  }

  saveTemplateDocument(request: Request, session: AppSession, target: StructureTarget): Promise<Response> {
    return saveTemplateDocumentOf(request, session, target.template, this.documentDeps())
  }

  templateDocumentEditor(session: AppSession, target: StructureTarget): Promise<Response> {
    return templateDocumentEditorOf(session, target.template, { profiles: this.profiles, now: () => this.bridge.now() })
  }

  templateDocumentPdf(target: StructureTarget): Promise<Response> {
    return templateDocumentPdfOf(target.template, this.documentDeps())
  }

  uploadedDocumentPdf(request: Request): Promise<Response> {
    return uploadedDocumentPdfOf(request)
  }

  onlyofficeDocument(request: Request): Promise<Response> {
    return onlyofficeDocument(request, this.documentDeps())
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
