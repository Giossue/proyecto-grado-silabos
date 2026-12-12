import { Controller, Post, Req } from "@nestjs/common"
import { ApiBody, ApiOkResponse, ApiProduces, ApiServiceUnavailableResponse, ApiTags, ApiTooManyRequestsResponse, ApiUnprocessableEntityResponse } from "@nestjs/swagger"
import { Authenticated } from "../../common/decorators/authenticated.decorator"
import { MessageDto, ValidationErrorDto } from "../../common/dtos/api-responses.dto"
import type { ApiRequest } from "../../common/http/web-request"
import { SPEECH_LIMIT, SPEECH_TEXT_MAX, synthesizeSpeech } from "../../server/accessibility/speech"
import { respond } from "../syllabus/queued-response"

@ApiTags("Accesibilidad")
@Controller("accessibility")
export class AccessibilityController {
  @Post("speech")
  @Authenticated({ verified: true, rateLimit: SPEECH_LIMIT })
  @ApiBody({ schema: { type: "object", required: ["text"], properties: { text: { type: "string", maxLength: SPEECH_TEXT_MAX, description: "Frase que se leerá en voz alta." } } } })
  @ApiProduces("audio/wav")
  @ApiOkResponse({ description: "Audio WAV de la frase, con la voz de Piper del servidor." })
  @ApiUnprocessableEntityResponse({ description: "Errores por campo.", type: ValidationErrorDto })
  @ApiTooManyRequestsResponse({ description: "Más de 120 frases por minuto.", type: MessageDto })
  @ApiServiceUnavailableResponse({ description: "El servicio de voz no está disponible.", type: MessageDto })
  speech(@Req() request: ApiRequest) {
    return respond(request, (web) => synthesizeSpeech(web))
  }
}
