import { type INestApplication, RequestMethod } from "@nestjs/common"
import { Reflector } from "@nestjs/core"
import type { NestExpressApplication } from "@nestjs/platform-express"
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger"
import cookieParser from "cookie-parser"
import type { NextFunction, Request, Response } from "express"
import { cleanupOpenApiDoc } from "nestjs-zod"
import { API_PREFIX, webOrigins } from "./config/api.config"
import { ApiExceptionFilter } from "./common/filters/api-exception.filter"
import { ApiResponseInterceptor } from "./common/interceptors/api-response.interceptor"
import { rawBodyMiddleware } from "./common/middleware/raw-body.middleware"
import { ZodValidationPipe } from "./common/pipes/zod-validation.pipe"
import { SESSION_COOKIE } from "./common/decorators/authenticated.decorator"
import { UNPREFIXED_PATHS } from "./common/http/root-paths"
import { type ApiRequest, webRequestOf } from "./common/http/web-request"
import { sendWebResponse } from "./common/http/web-response"
import { unknownJsonRoute } from "./server/http/router"

export const DOCS_PATH = "api/docs"

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-src 'none'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ")

export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy": CONTENT_SECURITY_POLICY,
  "Strict-Transport-Security": "max-age=63072000",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
}

export function useSecurityHeaders(app: NestExpressApplication): NestExpressApplication {
  app.use((_request: Request, response: Response, next: NextFunction) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.setHeader(name, value)
    next()
  })
  return app
}

export function configureApi(app: NestExpressApplication): NestExpressApplication {
  app.disable("x-powered-by")
  app.set("etag", false)
  app.use(rawBodyMiddleware)
  app.use(cookieParser())
  app.enableCors({ origin: webOrigins(), credentials: true, preflightContinue: true })
  app.setGlobalPrefix(API_PREFIX, { exclude: UNPREFIXED_PATHS.map((path) => ({ path, method: RequestMethod.ALL })) })
  app.useGlobalPipes(new ZodValidationPipe())
  app.useGlobalFilters(new ApiExceptionFilter())
  app.useGlobalInterceptors(new ApiResponseInterceptor(app.get(Reflector)))
  return app
}

export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle("Sílabos UEB API")
    .setDescription("API del sistema de sílabos. Las rutas viven bajo /api/v1 y usan la cookie de sesión del ingreso.")
    .setVersion("1.0")
    .addCookieAuth(SESSION_COOKIE)
    .build()
  const document = cleanupOpenApiDoc(SwaggerModule.createDocument(app, config))
  SwaggerModule.setup(DOCS_PATH, app, document, { jsonDocumentUrl: `${DOCS_PATH}-json` })
}

export function useJsonNotFound(app: NestExpressApplication): NestExpressApplication {
  app.use((request: ApiRequest, response: Response) => {
    void sendWebResponse(response, unknownJsonRoute(webRequestOf(request)))
  })
  return app
}
