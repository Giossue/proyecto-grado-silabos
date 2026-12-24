import { Inject, Injectable } from "@nestjs/common"
import { PrismaService } from "../../prisma/prisma.service"
import type { RequiredDocuments } from "../../server/academic/requiredDocuments"
import type { CareerReadinessFacts, ProcessSyllabusCounts, SetupRepository } from "../../server/dashboard/setupChecklist"
import { setupRepositoryOn } from "../../server/dashboard/setupQueries"

@Injectable()
export class PrismaSetupRepository implements SetupRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async activeFacultyExists(): Promise<boolean> {
    return (await this.prisma.facultades.findFirst({ where: { facultad_activa: true }, select: { facultad_id: true } })) !== null
  }

  facultiesWithoutLogo(): Promise<string[]> {
    return setupRepositoryOn(this.prisma).facultiesWithoutLogo()
  }

  activeCareerCount(): Promise<number> {
    return this.prisma.carreras.count({ where: { carrera_activa: true } })
  }

  activeCareersWithoutCoordinator(): Promise<number> {
    return this.prisma.carreras.count({ where: { carrera_activa: true, asignaciones_rol: { none: { rol: "coordinador", asignacion_rol_activa: true } } } })
  }

  async activeUserWithRole(role: string): Promise<boolean> {
    const user = await this.prisma.usuarios.findFirst({ where: { usuario_activo: true, asignaciones_rol: { some: { asignacion_rol_activa: true, rol: role } } }, select: { usuario_id: true } })
    return user !== null
  }

  async processExists(): Promise<boolean> {
    return (await this.prisma.convocatorias_universidad.findFirst({ select: { convocatoria_universidad_id: true } })) !== null
  }

  templateHasDocument(): Promise<boolean> {
    return setupRepositoryOn(this.prisma).templateHasDocument()
  }

  processSyllabusCounts(processId: string): Promise<ProcessSyllabusCounts> {
    return setupRepositoryOn(this.prisma).processSyllabusCounts(processId)
  }

  // Same query as the server repository, so both count the subjects of every malla that is not closed.
  careerReadiness(careerId: string): Promise<CareerReadinessFacts | null> {
    return setupRepositoryOn(this.prisma).careerReadiness(careerId)
  }

  async careerHasActiveTeacher(careerId: string): Promise<boolean> {
    const teacher = await this.prisma.asignaciones_rol.findFirst({
      where: { asignacion_rol_activa: true, rol: "docente", carrera_id: careerId, usuarios: { is: { usuario_activo: true } } },
      select: { asignacion_rol_id: true },
    })
    return teacher !== null
  }

  requiredDocuments(careerId: string | null): Promise<RequiredDocuments> {
    return setupRepositoryOn(this.prisma).requiredDocuments(careerId)
  }
}
