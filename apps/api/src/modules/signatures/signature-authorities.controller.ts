import { Controller, Get, HttpCode, Inject, Post } from "@nestjs/common"
import { ApiOkResponse, ApiTags, ApiTooManyRequestsResponse } from "@nestjs/swagger"
import { Authenticated } from "../../common/decorators/authenticated.decorator"
import { Roles } from "../../common/decorators/roles.decorator"
import { MessageDto } from "../../common/dtos/api-responses.dto"
import { PrismaService } from "../../prisma/prisma.service"
import { authorityCheckDepsOn, authorityOverview, checkAuthorities, type AuthorityCheckDeps, type AuthorityOverview } from "../../server/signatures/authorityCheck"

const ADMINISTRATOR = "administrador"

@ApiTags("Firmas")
@Controller("admin/signature-authorities")
export class SignatureAuthoritiesController {
  private readonly deps: AuthorityCheckDeps

  constructor(@Inject(PrismaService) prisma: PrismaService) {
    this.deps = authorityCheckDepsOn(prisma)
  }

  @Get()
  @Authenticated({ verified: true, activeRole: "required" })
  @Roles(ADMINISTRATOR)
  @ApiOkResponse({ description: "Entidades certificadoras que se aceptan al firmar y su última comparación con la lista oficial de FirmaEC." })
  show(): Promise<AuthorityOverview> {
    return authorityOverview(this.deps)
  }

  @Post("check")
  @HttpCode(200)
  @Authenticated({ verified: true, activeRole: "required", rateLimit: { name: "throttle:entidades", maxAttempts: 5, decaySeconds: 60 } })
  @Roles(ADMINISTRATOR)
  @ApiOkResponse({ description: "Compara ahora con la lista oficial y devuelve el resultado; no cambia la lista. Si la fuente no responde, `failed_at` lleva la hora." })
  @ApiTooManyRequestsResponse({ description: "Más de 5 comprobaciones por minuto.", type: MessageDto })
  async check(): Promise<AuthorityOverview> {
    await checkAuthorities(this.deps)
    return authorityOverview(this.deps)
  }
}
