import { createParamDecorator, type ExecutionContext } from "@nestjs/common"
import { type ApiRequest, webRequestOf } from "../../common/http/web-request"

export const WebRequest = createParamDecorator((_data: unknown, context: ExecutionContext): Request => webRequestOf(context.switchToHttp().getRequest<ApiRequest>()))
