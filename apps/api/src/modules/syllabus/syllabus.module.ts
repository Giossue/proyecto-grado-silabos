import { Module } from "@nestjs/common"
import { AcademicModule } from "../academic/academic.module"
import { CoordinationConvocationsController } from "./coordination-convocations.controller"
import { CoordinationReviewsController } from "./coordination-reviews.controller"
import { PublicSyllabiController } from "./public-syllabi.controller"
import { RouteAllowsGuard } from "./route-allows.guard"
import { SYLLABUS_PRELOADERS } from "./syllabus.preloaders"
import { SYLLABUS_DEPS_PROVIDERS } from "./syllabus.providers"
import { TeacherAssistantController } from "./teacher-assistant.controller"
import { TeacherController } from "./teacher.controller"

@Module({
  imports: [AcademicModule],
  controllers: [CoordinationConvocationsController, CoordinationReviewsController, TeacherController, TeacherAssistantController, PublicSyllabiController],
  providers: [...SYLLABUS_DEPS_PROVIDERS, ...SYLLABUS_PRELOADERS, RouteAllowsGuard],
})
export class SyllabusModule {}
