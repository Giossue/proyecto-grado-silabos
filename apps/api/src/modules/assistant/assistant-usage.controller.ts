import { Controller, Get, Inject, Param } from "@nestjs/common"
import { ApiForbiddenResponse, ApiNotFoundResponse, ApiOkResponse, ApiParam, ApiQuery, ApiTags, ApiUnprocessableEntityResponse } from "@nestjs/swagger"
import { SPENDING_GROUPS, SPENDING_RANGES } from "@silabos/shared/schemas/assistantUsage"
import { ASSISTANT_SPENDING_SORTS, SORT_DIRECTIONS } from "@silabos/shared/schemas/listSort"
import { Authenticated } from "../../common/decorators/authenticated.decorator"
import { PageContext, QueryInput, type PageLinks } from "../../common/decorators/query-input.decorator"
import { Roles } from "../../common/decorators/roles.decorator"
import { MessageDto, ValidationErrorDto } from "../../common/dtos/api-responses.dto"
import { balanceDays, type AssistantBalance } from "../../server/ai/balance"
import { careerSummary, careerUsage, teacherConversation, teacherUsage, usageByCareer, type AssistantUsageRepository } from "../../server/ai/usageByCareer"
import { spendingListing, spendingSummary } from "../../server/ai/usageListing"
import { jsonError } from "../../server/http/responses"
import { institutionToday, systemNow } from "../../server/shared/clock"
import { ROLE_ADMINISTRATOR } from "../../server/syllabus/policy"
import { ASSISTANT_BALANCE, ASSISTANT_USAGE } from "./assistant-usage.tokens"
import { AssistantSpendingFiltersDto, AssistantSpendingSummaryDto, AssistantUsageFiltersDto } from "./dto/assistant-usage.dto"

const VALIDATION = { description: "Errores por filtro.", type: ValidationErrorDto }
const RANGE = { name: "range", required: false, enum: SPENDING_RANGES, description: "Últimos días, contando hoy; 30 de entrada." }
const NO_CAREER = { description: "La carrera no existe.", type: MessageDto }
const NO_TEACHER = { description: "El docente no existe.", type: MessageDto }
const NO_CONVERSATION = { description: "No hay chats de ese docente en esa materia.", type: MessageDto }
const CAREER = { name: "career", type: String, description: "Código de la carrera, o `institucional` para los documentos de todas." }

@ApiTags("Uso del asistente del docente")
@Controller("admin/assistant")
@ApiForbiddenResponse({ description: "Solo con el rol de Administrador activo.", type: MessageDto })
export class AssistantUsageController {
  constructor(
    @Inject(ASSISTANT_USAGE) private readonly usage: AssistantUsageRepository,
    @Inject(ASSISTANT_BALANCE) private readonly balanceNow: () => Promise<AssistantBalance | null>,
  ) {}

  @Get("usage")
  @Authenticated({ verified: true, activeRole: "required" })
  @Roles(ROLE_ADMINISTRATOR)
  @ApiQuery({ name: "period", required: false, format: "uuid", type: String })
  @ApiOkResponse({ description: "Lo que usó cada carrera: docentes, preguntas, documentos leídos, costo en dólares y último uso. Los documentos institucionales van en una fila sin carrera." })
  @ApiUnprocessableEntityResponse(VALIDATION)
  byCareer(@QueryInput() filters: AssistantUsageFiltersDto) {
    return usageByCareer(this.usage, filters)
  }

  @Get("usage/careers/:career")
  @Authenticated({ verified: true, activeRole: "required" })
  @Roles(ROLE_ADMINISTRATOR)
  @ApiParam(CAREER)
  @ApiOkResponse({ description: "El desglose de una carrera: en `threads`, lo que preguntó cada docente en cada materia y período; en `documents`, cada documento leído al subirlo, con su costo." })
  @ApiNotFoundResponse(NO_CAREER)
  async career(@Param("career") code: string) {
    return (await careerUsage(this.usage, code)) ?? jsonError(404, NO_CAREER.description)
  }

  @Get("usage/careers/:career/summary")
  @Authenticated({ verified: true, activeRole: "required" })
  @Roles(ROLE_ADMINISTRATOR)
  @ApiParam(CAREER)
  @ApiQuery(RANGE)
  @ApiOkResponse({ description: "El mismo resumen del gasto (`spending/summary`), solo de esa carrera, y las cinco personas que más gastaron." })
  @ApiNotFoundResponse(NO_CAREER)
  @ApiUnprocessableEntityResponse(VALIDATION)
  async careerSummary(@Param("career") code: string, @QueryInput() filters: AssistantSpendingSummaryDto) {
    return (await careerSummary(this.usage, code, filters, institutionToday())) ?? jsonError(404, NO_CAREER.description)
  }

  @Get("usage/teachers/:teacher")
  @Authenticated({ verified: true, activeRole: "required" })
  @Roles(ROLE_ADMINISTRATOR)
  @ApiParam({ name: "teacher", format: "uuid" })
  @ApiOkResponse({ description: "Un docente y las materias en las que usó el asistente, la más reciente primero." })
  @ApiNotFoundResponse(NO_TEACHER)
  async teacher(@Param("teacher") id: string) {
    return (await teacherUsage(this.usage, id)) ?? jsonError(404, NO_TEACHER.description)
  }

  @Get("usage/teachers/:teacher/parallels/:parallel/periods/:period")
  @Authenticated({ verified: true, activeRole: "required" })
  @Roles(ROLE_ADMINISTRATOR)
  @ApiParam({ name: "teacher", format: "uuid" })
  @ApiParam({ name: "parallel", format: "uuid" })
  @ApiParam({ name: "period", format: "uuid" })
  @ApiOkResponse({ description: "Todos los chats de un docente en una materia y un período, en orden, con sus mensajes; cada respuesta trae en `usage` el modelo, los segundos, los tokens, las consultas a internet y su costo, y cada chat, si sigue abierto o qué pasó con su sílabo." })
  @ApiNotFoundResponse(NO_CONVERSATION)
  async conversation(@Param("teacher") teacher: string, @Param("parallel") parallel: string, @Param("period") period: string) {
    return (await teacherConversation(this.usage, teacher, parallel, period, systemNow())) ?? jsonError(404, NO_CONVERSATION.description)
  }

  @Get("spending")
  @Authenticated({ verified: true, activeRole: "required" })
  @Roles(ROLE_ADMINISTRATOR)
  @ApiQuery(RANGE)
  @ApiQuery({ name: "sort", required: false, enum: ASSISTANT_SPENDING_SORTS })
  @ApiQuery({ name: "dir", required: false, enum: SORT_DIRECTIONS })
  @ApiQuery({ name: "page", required: false, type: Number })
  @ApiQuery({ name: "group", required: false, enum: SPENDING_GROUPS })
  @ApiOkResponse({ description: "Gasto del asistente agrupado por período, facultad, carrera, persona o modelo; `average_usd` es lo que costó cada pregunta, sin los documentos." })
  @ApiUnprocessableEntityResponse(VALIDATION)
  spending(@QueryInput() filters: AssistantSpendingFiltersDto, @PageContext() links: PageLinks) {
    return spendingListing(this.usage, links, filters, institutionToday())
  }

  @Get("spending/summary")
  @Authenticated({ verified: true, activeRole: "required" })
  @Roles(ROLE_ADMINISTRATOR)
  @ApiQuery(RANGE)
  @ApiOkResponse({ description: "Resumen del gasto para las gráficas: totales, lo gastado en los días anteriores a ese tramo (`previous_usd`), cuánto se fue en cada uso y una serie por día, o por mes si pasa de 92 días." })
  @ApiUnprocessableEntityResponse(VALIDATION)
  summary(@QueryInput() filters: AssistantSpendingSummaryDto) {
    return spendingSummary(this.usage, filters, institutionToday())
  }

  @Get("balance")
  @Authenticated({ verified: true, activeRole: "required" })
  @Roles(ROLE_ADMINISTRATOR)
  @ApiOkResponse({ description: "Saldo que queda en la cuenta del proveedor de la IA elegida; `null` si no lo informa o no contesta; `days` dice para cuántos días alcanza al ritmo del último mes." })
  async balance() {
    const balance = await this.balanceNow()
    return { balance: balance === null ? null : { ...balance, days: await balanceDays(balance, this.usage, institutionToday()) } }
  }
}
