import { Controller, Get, Inject, NotFoundException, Param } from "@nestjs/common"
import { ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from "@nestjs/swagger"
import { MessageDto } from "../../common/dtos/api-responses.dto"
import { PrismaService } from "../../prisma/prisma.service"
import { publicSignature, type PublicSignature } from "../../server/signatures/signatureVerification"

@ApiTags("Firmas")
@Controller("signatures/verification")
export class SignatureVerificationController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get(":code")
  @ApiOperation({ summary: "Consulta pública de una firma por el código del QR: quién firmó, con qué rol, cuándo y para qué sílabo." })
  @ApiParam({ name: "code", description: "Código de verificación de 20 caracteres hexadecimales." })
  @ApiOkResponse({ description: "Datos públicos de la firma." })
  @ApiNotFoundResponse({ description: "No existe una firma con ese código.", type: MessageDto })
  async show(@Param("code") code: string): Promise<PublicSignature> {
    const signature = await publicSignature(this.prisma, code)
    if (!signature) throw new NotFoundException("No existe una firma con ese código.")
    return signature
  }
}
