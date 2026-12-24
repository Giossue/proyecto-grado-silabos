import { Controller, Get, Inject, Param } from "@nestjs/common"
import { ApiForbiddenResponse, ApiNotFoundResponse, ApiOkResponse, ApiParam, ApiQuery, ApiTags, ApiUnprocessableEntityResponse } from "@nestjs/swagger"
import { CHAT_STATES } from "@silabos/shared/lib/assistantChatState"
import { SPENDING_GROUPS, SPENDING_RANGES } from "@silabos/shared/schemas/assistantUsage"
import { ASSISTANT_CHAT_SORTS, ASSISTANT_SPENDING_SORTS, SORT_DIRECTIONS } from "@silabos/shared/schemas/listSort"
import { Authenticated } from "../../common/decorators/authenticated.decorator"
import { PageContext, QueryInput, type PageLinks } from "../../common/decorators/query-input.decorator"
import { Roles } from "../../common/decorators/roles.decorator"
import { MessageDto, ValidationErrorDto } from "../../common/dtos/api-responses.dto"
import { balanceDays, type AssistantBalance } from "../../server/ai/balance"
import { chatDetail, chatsListing, spendingListing, spendingSummary, type AssistantUsageRepository } from "../../server/ai/usageListing"
import { jsonError } from "../../server/http/responses"
import { institutionToday, systemNow } from "../../server/shared/clock"
import { ROLE_ADMINISTRATOR } from "../../server/syllabus/policy"
import { ASSISTANT_BALANCE, ASSISTANT_USAGE } from "./assistant-usage.tokens"
import { AssistantChatFiltersDto, AssistantSpendingFiltersDto, AssistantSpendingSummaryDto } from "./dto/assistant-usage.dto"

const VALIDATION = { description: "Errores por filtro.", type: ValidationErrorDto }
const RANGE = { name: "range", required: false, enum: SPENDING_RANGES, description: "Últimos días, contando hoy; 30 de entrada." }
const NOT_FOUND = { description: "El chat no existe.", type: MessageDto }

function FilterQueries(sorts: readonly string[]) {
  return (target: object, key: string | symbol, descriptor: PropertyDescriptor) => {
    ApiQuery({ name: "q", required: false, type: String, description: "Nombre del docente o de la asignatura." })(target, key, descriptor)
    for (const name of ["period", "faculty", "career", "teacher"]) ApiQuery({ name, required: false, format: "uuid", type: String })(target, key, descriptor)
    ApiQuery({ name: "state", required: false, enum: CHAT_STATES, description: "Estado del chat: si sigue abierto o qué pasó con él o con su sílabo." })(target, key, descriptor)
    ApiQuery({ name: "sort", required: false, enum: sorts })(target, key, descriptor)
    ApiQuery({ name: "dir", required: false, enum: SORT_DIRECTIONS })(target, key, descriptor)
    ApiQuery({ name: "page", required: false, type: Number })(target, key, descriptor)
  }
}

@ApiTags("Uso del asistente del docente")
@Controller("admin/assistant")
@ApiForbiddenResponse({ description: "Solo con el rol de Administrador activo.", type: MessageDto })
export class AssistantUsageController {
  constructor(
    @Inject(ASSISTANT_USAGE) private readonly usage: AssistantUsageRepository,
    @Inject(ASSISTANT_BALANCE) private readonly balanceNow: () => Promise<AssistantBalance | null>,
  ) {}

  @Get("chats")
  @Authenticated({ verified: true, activeRole: "required" })
  @Roles(ROLE_ADMINISTRATOR)
  @FilterQueries(ASSISTANT_CHAT_SORTS)
  @ApiOkResponse({ description: "Chats del asistente, de 20 en 20, con docente, asignatura, carrera, período, estado, preguntas y costo en dólares; en `state_reason` y `state_at`, por qué y cuándo dejó de existir su sílabo; `totals` suma todos los que pasan los filtros." })
  @ApiUnprocessableEntityResponse(VALIDATION)
  chats(@QueryInput() filters: AssistantChatFiltersDto, @PageContext() links: PageLinks) {
    return chatsListing(this.usage, links, filters)
  }

  @Get("chats/:chat")
  @Authenticated({ verified: true, activeRole: "required" })
  @Roles(ROLE_ADMINISTRATOR)
  @ApiParam({ name: "chat", format: "uuid" })
  @ApiOkResponse({ description: "Un chat con sus preguntas y respuestas; cada respuesta trae en `usage` el modelo, los segundos, las herramientas, los tokens del chat y de los documentos, las consultas a internet y su costo." })
  @ApiNotFoundResponse(NOT_FOUND)
  async chat(@Param("chat") id: string) {
    return (await chatDetail(this.usage, id, systemNow())) ?? jsonError(404, NOT_FOUND.description)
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
