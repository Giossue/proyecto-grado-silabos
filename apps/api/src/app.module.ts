import { Module } from "@nestjs/common"
import { ConfigModule } from "@nestjs/config"
import { envFiles } from "./config/workspace"
import { AcademicModule } from "./modules/academic/academic.module"
import { AuthModule } from "./modules/auth/auth.module"
import { DashboardModule } from "./modules/dashboard/dashboard.module"
import { ExportsModule } from "./modules/exports/exports.module"
import { FallbackModule } from "./modules/fallback/fallback.module"
import { HelpModule } from "./modules/help/help.module"
import { LibraryModule } from "./modules/library/library.module"
import { MailModule } from "./modules/mail/mail.module"
import { NotificationsModule } from "./modules/notifications/notifications.module"
import { ProcessesModule } from "./modules/processes/processes.module"
import { SignaturesModule } from "./modules/signatures/signatures.module"
import { AssistantUsageModule } from "./modules/assistant/assistant-usage.module"
import { SettingsModule } from "./modules/settings/settings.module"
import { SyllabusModule } from "./modules/syllabus/syllabus.module"
import { TemplateModule } from "./modules/template/template.module"
import { UsersModule } from "./modules/users/users.module"
import { KeycloakModule } from "./modules/keycloak/keycloak.module"
import { PrismaModule } from "./prisma/prisma.module"

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: envFiles() }),
    PrismaModule,
    AuthModule,
    MailModule,
    NotificationsModule,
    AcademicModule,
    SyllabusModule,
    TemplateModule,
    LibraryModule,
    DashboardModule,
    HelpModule,
    ExportsModule,
    UsersModule,
    SettingsModule,
    AssistantUsageModule,
    ProcessesModule,
    KeycloakModule,
    SignaturesModule,
    FallbackModule,
  ],
})
export class AppModule {}
