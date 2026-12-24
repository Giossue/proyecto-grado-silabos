import { type MiddlewareConsumer, Module, type NestModule } from "@nestjs/common"
import { PhpInputMiddleware } from "../../common/middleware/php-input.middleware"
import { PrismaService } from "../../prisma/prisma.service"
import { assistantUsageOn } from "../../server/ai/usageQueries"
import { AssistantUsageController } from "./assistant-usage.controller"
import { ASSISTANT_USAGE } from "./assistant-usage.tokens"

@Module({
  controllers: [AssistantUsageController],
  providers: [{ provide: ASSISTANT_USAGE, useFactory: (prisma: PrismaService) => assistantUsageOn(prisma), inject: [PrismaService] }],
})
export class AssistantUsageModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(PhpInputMiddleware).forRoutes(AssistantUsageController)
  }
}
