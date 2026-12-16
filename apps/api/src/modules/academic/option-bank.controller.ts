import { Controller, Delete, Get, Inject, Param, Post, Put, Req } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiTags, ApiTooManyRequestsResponse, ApiUnprocessableEntityResponse } from "@nestjs/swagger"
import { ValidationErrorDto } from "../../common/dtos/api-responses.dto"
import type { ApiRequest } from "../../common/http/web-request"
import type { WebReply } from "../../common/http/web-reply"
import { PrismaService } from "../../prisma/prisma.service"
import { showOptionBankProposal, storeOptionBankProposal, type OptionBankProposalDeps } from "../../server/academic/optionBankProposal"
import { dispatchOptionBankProposal } from "../../server/academic/optionBankProposalJob"
import { createOptionBankProposalStore } from "../../server/academic/optionBankProposalStore"
import { careerSubjects } from "../../server/academic/optionBankStore"
import { assistantAvailable, aiConfig } from "../../server/ai/config"
import { postMaxSize } from "../../server/files/uploads"
import { storageWriter } from "../../server/http/storageWriter"
import { sharedRateLimiter } from "../../server/http/throttle"
import { currentTargets, destroyOptionBankEntry, showOptionBank, storeOptionBankEntry, updateOptionBankEntry, type OptionBankDeps } from "../../server/academic/optionBank"
import type { BridgeDeps } from "../../server/auth/types"
import { careerProfileBlock } from "../../server/configuration/subjectProfile"
import { createTemplateStore } from "../../server/shared/templateStore"
import { AUTH_BRIDGE } from "../auth/auth.tokens"
import { handled, SessionInHandler } from "./academic-handler"
import { OptionBankPrismaRepository } from "./repositories/option-bank.repository"

const VALIDATION = { description: "Errores por campo o proyecto de carrera bloqueado.", type: ValidationErrorDto }
const CAREER = { name: "career", format: "uuid", description: "Carrera sobre la que trabaja el administrador." }
const OPTION = { name: "option", format: "uuid" }
const PROPOSAL = { name: "proposal", format: "uuid", description: "Id de la propuesta (respuesta de la IA)." }
const PROPOSAL_BODY = {
  schema: {
    type: "object",
    required: ["request"],
    properties: {
      "documents[]": { type: "array", maxItems: 10, items: { type: "string", format: "uuid" }, description: "Documentos de apoyo de la carrera que lee la IA." },
      file: { type: "string", format: "binary", description: "PDF, Word o Excel de hasta 20 MB que la IA lee solo para esta propuesta; no se guarda como documento de apoyo." },
      request: { type: "string", minLength: 1, maxLength: 500, description: "Indicaciones de Coordinación para la IA." },
    },
  },
}

const aiReady = (): boolean => {
  const config = aiConfig()
  return config.driver.trim().toLowerCase() === "deepseek" && assistantAvailable(config)
}

const BODY = {
  schema: {
    type: "object",
    required: ["name", "options"],
    properties: {
      name: { type: "string", minLength: 1, maxLength: 120, description: "Nombre del grupo." },
      options: { type: "array", minItems: 1, maxItems: 50, items: { type: "string", minLength: 1, maxLength: 1000 }, description: "Textos que el docente puede pegar; se quitan los vacíos y los repetidos." },
      targets: { type: "array", items: { type: "string" }, description: "Ids de destino: clave del campo o clave/ruta de la columna. Sin ninguno, el grupo no aparece al docente." },
    },
  },
}

@ApiTags("Banco de opciones")
@SessionInHandler()
@Controller()
export class OptionBankController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AUTH_BRIDGE) private readonly bridge: BridgeDeps,
    @Inject(OptionBankPrismaRepository) private readonly options: OptionBankPrismaRepository,
  ) {}

  private deps(): OptionBankDeps {
    return { bridge: this.bridge, store: this.options, templates: createTemplateStore(this.prisma), careerBlock: (careerId) => careerProfileBlock(this.prisma, careerId) }
  }

  private proposalDeps(): OptionBankProposalDeps {
    return {
      bridge: this.bridge,
      store: createOptionBankProposalStore(this.prisma),
      targets: () => currentTargets(createTemplateStore(this.prisma)),
      subjects: (careerId) => careerSubjects(this.prisma, careerId),
      careerBlock: (careerId) => careerProfileBlock(this.prisma, careerId),
      aiReady,
      storage: storageWriter(),
      limiter: sharedRateLimiter(),
      newId: randomUUID,
      dispatch: dispatchOptionBankProposal,
      maxPostSize: postMaxSize(),
    }
  }

  @Post("coordination/option-bank/proposals")
  @ApiOperation({ summary: "Pide a la IA una propuesta de grupos para el banco de la carrera a partir de documentos." })
  @ApiConsumes("multipart/form-data")
  @ApiBody(PROPOSAL_BODY)
  @ApiUnprocessableEntityResponse(VALIDATION)
  @ApiTooManyRequestsResponse({ description: "Más de 10 propuestas en una hora." })
  propose(@Req() request: ApiRequest): Promise<WebReply> {
    return handled(request, (web) => storeOptionBankProposal(web, this.proposalDeps()))
  }

  @Get("coordination/option-bank/proposals/:proposal")
  @ApiOperation({ summary: "Estado y grupos de una propuesta de la IA pedida por quien consulta." })
  @ApiParam(PROPOSAL)
  proposal(@Req() request: ApiRequest, @Param("proposal") proposal: string): Promise<WebReply> {
    return handled(request, (web) => showOptionBankProposal(web, proposal, this.proposalDeps()))
  }

  @Get("coordination/option-bank")
  @ApiOperation({ summary: "Opciones del banco de la carrera y los campos donde se pueden mostrar." })
  list(@Req() request: ApiRequest): Promise<WebReply> {
    return handled(request, (web) => showOptionBank(web, this.deps()))
  }

  @Post("coordination/option-bank")
  @ApiOperation({ summary: "Agrega opciones al banco de la carrera." })
  @ApiBody(BODY)
  @ApiUnprocessableEntityResponse(VALIDATION)
  store(@Req() request: ApiRequest): Promise<WebReply> {
    return handled(request, (web) => storeOptionBankEntry(web, this.deps()))
  }

  @Put("coordination/option-bank/:option")
  @ApiOperation({ summary: "Guarda las opciones y los campos de una entrada del banco." })
  @ApiParam(OPTION)
  @ApiBody(BODY)
  @ApiUnprocessableEntityResponse(VALIDATION)
  update(@Req() request: ApiRequest, @Param("option") option: string): Promise<WebReply> {
    return handled(request, (web) => updateOptionBankEntry(web, option, this.deps()))
  }

  @Delete("coordination/option-bank/:option")
  @ApiOperation({ summary: "Elimina una entrada del banco." })
  @ApiParam(OPTION)
  @ApiUnprocessableEntityResponse(VALIDATION)
  remove(@Req() request: ApiRequest, @Param("option") option: string): Promise<WebReply> {
    return handled(request, (web) => destroyOptionBankEntry(web, option, this.deps()))
  }

  @Get("admin/careers/:career/option-bank")
  @ApiOperation({ summary: "Opciones del banco de la carrera indicada (administración)." })
  @ApiParam(CAREER)
  adminList(@Req() request: ApiRequest, @Param("career") career: string): Promise<WebReply> {
    return handled(request, (web) => showOptionBank(web, this.deps(), career))
  }

  @Post("admin/careers/:career/option-bank")
  @ApiOperation({ summary: "Agrega opciones al banco de la carrera indicada (administración)." })
  @ApiParam(CAREER)
  @ApiBody(BODY)
  @ApiUnprocessableEntityResponse(VALIDATION)
  adminStore(@Req() request: ApiRequest, @Param("career") career: string): Promise<WebReply> {
    return handled(request, (web) => storeOptionBankEntry(web, this.deps(), career))
  }

  @Put("admin/careers/:career/option-bank/:option")
  @ApiOperation({ summary: "Guarda una entrada del banco de la carrera indicada (administración)." })
  @ApiParam(CAREER)
  @ApiParam(OPTION)
  @ApiBody(BODY)
  @ApiUnprocessableEntityResponse(VALIDATION)
  adminUpdate(@Req() request: ApiRequest, @Param("career") career: string, @Param("option") option: string): Promise<WebReply> {
    return handled(request, (web) => updateOptionBankEntry(web, option, this.deps(), career))
  }

  @Delete("admin/careers/:career/option-bank/:option")
  @ApiOperation({ summary: "Elimina una entrada del banco de la carrera indicada (administración)." })
  @ApiParam(CAREER)
  @ApiParam(OPTION)
  @ApiUnprocessableEntityResponse(VALIDATION)
  adminRemove(@Req() request: ApiRequest, @Param("career") career: string, @Param("option") option: string): Promise<WebReply> {
    return handled(request, (web) => destroyOptionBankEntry(web, option, this.deps(), career))
  }
}
