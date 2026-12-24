# Sílabos UEB

Sílabos UEB es el sistema web de la Universidad Estatal de Bolívar para la elaboración, revisión, firma digital y aprobación de sílabos. Integra la malla curricular, el proyecto de cada carrera y la asignación docente para generar los sílabos de cada periodo académico.

[Gestión académica](#gestión-académica) · [Desarrollo local](#desarrollo-local) · [Pruebas](#pruebas) · [Despliegue](#despliegue) · [Arquitectura](#arquitectura)

## Gestión académica

Cada usuario puede tener varios roles y pertenecer a distintas carreras. Al iniciar su trabajo, selecciona el rol y la carrera correspondientes.

### Preparación del periodo académico

1. **Plantilla institucional.** Administración gestiona las facultades, las carreras y las cuentas de usuario. Define una plantilla única para la universidad y establece qué campos contienen texto fijo y cuáles corresponden a Coordinación o al docente.
2. **Apertura institucional.** Una vez disponible la plantilla y cargado el logotipo de cada facultad, Administración establece las fechas del periodo y abre el proceso de sílabos. Solo Administración puede pausarlo.
3. **Preparación de la carrera.** Coordinación configura la malla curricular, registra a los docentes y crea los paralelos. En el **proyecto de carrera**, completa los contenidos que le corresponden por asignatura. Puede editar un mismo campo en varias asignaturas e importar determinados datos desde Excel.
4. **Apertura por carrera.** Cuando Administración abre el proceso, queda abierto en todas las carreras activas. Coordinación prepara la suya antes o durante el proceso.

El sistema genera **un sílabo por cada paralelo con docente asignado**. Para los demás paralelos, lo genera al asignar al docente.

Coordinación puede modificar la malla o el proyecto de carrera durante el proceso. Si los cambios afectan a sílabos enviados o aprobados, el sistema solicita confirmación.

### Elaboración y aprobación

El docente completa el sílabo en línea con guardado automático. Al enviarlo, el sistema conserva la versión firmada y registra su huella digital SHA-256.

```mermaid
flowchart TD
    D["Docente · Elabora o corrige el sílabo"] -->|Firma y envía| B["Biblioteca · Verifica la bibliografía con apoyo de Koha"]
    B -->|Firma| C["Coordinación · Revisa el sílabo"]
    B -->|Solicita correcciones| D
    C -->|Solicita correcciones| D
    C -->|Aprueba| F["Documento final en Word y PDF"]
```

Los estados del sílabo son Sin iniciar, Borrador, En revisión, Corrección solicitada o Aprobado.

### Funciones complementarias

- **Asistentes de IA.** El asistente de Administración facilita el diseño de la plantilla. El del docente solo consulta información autorizada y propone textos que el docente decide si incorpora. La asistencia se puede desactivar.
- **Documentos de apoyo.** Administración define qué documentos se piden. Cada carrera sube los suyos en PDF y los institucionales se suben una sola vez para todas.
- **Notificaciones.** El sistema publica avisos internos y envía por correo un resumen diario de tareas pendientes.
- **Ayuda y accesibilidad.** Cada pantalla incluye una guía. La interfaz permite ajustar el tamaño del texto, activar el alto contraste, desactivar las animaciones y habilitar el modo para dislexia.

## Desarrollo local

### Requisitos

- Node.js 24 y pnpm 12. Corepack utiliza la versión fijada en `package.json`.
- PostgreSQL 18 y Redis 7.
- Collabora Online para la conversión a PDF (imagen de `infra/collabora`), opcional en desarrollo.
- Un token de GitHub con permiso de lectura para el paquete `@ueb-development/ui-core` de UEB-DEVELOPMENT.

### Instalación

El archivo `.npmrc` del repositorio especifica el registro de GitHub Packages. Guarde las credenciales fuera del repositorio, en `~/.npmrc` o en el archivo indicado por `NPM_CONFIG_USERCONFIG`. Agregue la siguiente línea y sustituya `<token>` por su credencial.

```ini
//npm.pkg.github.com/:_authToken=<token>
```

Desde la raíz del repositorio, instale las dependencias y prepare la configuración local. La instalación también genera el cliente de Prisma.

```bash
corepack enable
pnpm install --frozen-lockfile
cp .env.example .env.local
```

### Variables de entorno

Complete `.env.local` antes de iniciar los servicios. La API, el *worker*, Prisma y el script de inicialización leen este archivo. **Exclúyalo del control de versiones.**

| Variables | Uso |
| --- | --- |
| `DATABASE_URL`, `REDIS_URL`, `REDIS_PREFIX` | Conexiones a PostgreSQL y Redis, y prefijo de las claves de Redis. |
| `APP_KEY` | Clave de cifrado de 32 bytes codificada en Base64 con el prefijo `base64:`. Conserve la clave original si la base ya contiene datos. |
| `BETTER_AUTH_SECRET` | Secreto obligatorio para firmar las sesiones. Su modificación invalida todas las sesiones activas. |
| `FRONTEND_URL`, `BETTER_AUTH_URL` | Direcciones públicas de la aplicación y del servicio de autenticación. |
| `STATEFUL_DOMAINS` | Servidores y puertos de la interfaz autorizados por la API. |
| `API_PORT`, `API_INTERNAL_URL` | Puerto de la API (8000 por defecto) y dirección interna que la interfaz lee durante la compilación. |
| `STORAGE_DRIVER`, `STORAGE_PATH`, `S3_*` | Almacenamiento local o compatible con S3. |
| `COLLABORA_URL` | Servicio de conversión a PDF. |
| `MAIL_*` | Envío de correo. Con `MAIL_MAILER=log`, los mensajes se escriben en el registro. |
| `AI_*` | Asistentes de inteligencia artificial. |
| `CATALOG_DRIVER`, `KOHA_BASE_URL` | Integración con el catálogo bibliográfico. |
| `KEYCLOAK_*` | Autenticación opcional con Keycloak. |

Consulte la lista completa en [`.env.example`](.env.example) y la sección de despliegue de [`docs/sistema.md`](docs/sistema.md).

### Base de datos e inicio

> [!WARNING]
> Antes de migrar una base de datos existente, cree una copia de seguridad. Para modificar el esquema, cree una migración nueva y conserve intactas las que ya se aplicaron.

Para inicializar una base nueva, defina `SEED_ADMIN_EMAIL` y `SEED_ADMIN_PASSWORD`. Puede indicar el nombre del administrador en `SEED_ADMIN_NAME`.

```bash
pnpm db:migrate  # Aplica las migraciones pendientes
pnpm db:seed     # Crea el administrador inicial y la plantilla oficial
pnpm dev         # Inicia la interfaz y la API
```

Puede repetir `pnpm db:seed` sin duplicar registros. Para consultar el estado de las migraciones, ejecute `pnpm db:status`. Para regenerar el cliente de Prisma, utilice `pnpm db:generate`.

El *worker* requiere la API compilada. Una vez que `pnpm dev` complete la compilación inicial, ejecute en otra terminal el siguiente comando.

```bash
pnpm worker
```

- [Aplicación web](http://localhost:3000)
- [Documentación de la API](http://localhost:8000/api/docs)

## Pruebas

```bash
pnpm test:cambios  # Pruebas relacionadas con los cambios
pnpm test          # Suite completa de Vitest
pnpm typecheck     # Comprobación de tipos
pnpm lint          # Análisis estático
```

### Pruebas de extremo a extremo

> [!WARNING]
> Utilice exclusivamente una base de datos de pruebas. Algunas pruebas modifican registros, pausan el proceso de sílabos o lo dan por finalizado.

Playwright utiliza la API compilada, la interfaz en el puerto 3200 y el *worker*. Defina `E2E_PASSWORD` y `E2E_P12_PASSWORD`. Guarde las firmas de prueba en `apps/web/tests/e2e/.firmas` o especifique su ubicación en `E2E_SIGNATURES_DIR`.

```bash
pnpm build && pnpm test:e2e
```

## Despliegue

### Sin contenedores

Compile la aplicación e inicie la API y la interfaz.

```bash
pnpm build
pnpm start
```

Ejecute `pnpm worker` en un proceso independiente.

### Docker Compose

`compose.yaml` inicia la interfaz, la API, el *worker*, PostgreSQL, Redis, MinIO, ONLYOFFICE y Collabora. Las migraciones se aplican automáticamente al iniciar los servicios. Configure por separado el proxy HTTPS en el servidor.

```bash
cp .env.example .env
# Complete las variables y los secretos de .env antes de continuar
docker compose up -d --build
docker compose logs -f migrate api
```

Para inicializar una base nueva, exporte `SEED_ADMIN_EMAIL` y `SEED_ADMIN_PASSWORD` en la terminal y ejecute el siguiente comando.

```bash
docker compose run --rm -e SEED_ADMIN_EMAIL -e SEED_ADMIN_PASSWORD api node_modules/.bin/tsx scripts/seed.ts
```

### Dokploy

Con cada envío a `main`, el [flujo de GitHub Actions](.github/workflows/produccion.yml) compila las imágenes de los componentes modificados, las publica en `ghcr.io/giossue` y actualiza la rama `produccion`. Configure Dokploy para seguir esa rama, descargar las imágenes y reiniciar los servicios.

`compose.dokploy.yaml` despliega la interfaz, la API, el *worker*, ONLYOFFICE y Collabora. PostgreSQL, Redis y MinIO deben estar disponibles en el servidor. Cree el *bucket* de MinIO antes del primer despliegue.

> [!IMPORTANT]
> En Dokploy, las migraciones son manuales. Respalde la base de datos y ejecute el siguiente comando en la terminal del servicio `silabos-api`.

```bash
node_modules/.bin/prisma migrate deploy
```

## Arquitectura

```mermaid
flowchart TD
    N[Navegador] -->|HTTPS| W["Next.js · 3000"]
    W -->|Reenvío de solicitudes| A["NestJS · 8000"]
    A --> P[PostgreSQL]
    A --> R[Redis]
    A --> S["S3 o disco local"]
    A --> K["Koha y Keycloak opcional"]
    R -->|Colas| T[Worker]
    T --> G[Collabora]
    T --> M[Correo]
    T --> I[Proveedor de IA]
```

- **Interfaz web.** Es el único punto de acceso del navegador. Reenvía a la API las solicitudes a `/api/*`, `/logos/*`, `/images/silabo/*` y `/plantilla.schema.json`. Carece de acceso directo a la base de datos.
- **API.** Centraliza los permisos y el acceso a los datos. Los módulos de `apps/api/src/modules/` exponen bajo `/api/v1` la lógica de negocio definida en `apps/api/src/server/`.
- **Worker.** Procesa documentos, correos y solicitudes de IA mediante las colas `critica`, `documentos`, `ia` y `general`. Un generador propio produce el archivo Word a partir de la versión enviada y Collabora lo convierte a PDF.
- **PostgreSQL.** Es la fuente principal de datos. El esquema y las migraciones se encuentran en `apps/api/prisma/`. El SQL de las migraciones define las funciones, restricciones, disparadores, índices especiales y vistas que Prisma no representa.

### Seguridad

- El servidor almacena las sesiones en la base de datos y utiliza una cookie `HttpOnly`. Las contraseñas se protegen con bcrypt.
- La API restringe las solicitudes a los orígenes configurados y limita los intentos de inicio de sesión.
- El servidor comprueba los permisos por rol y carrera. Zod valida los datos de entrada.
- Cada firmante utiliza su certificado digital `.p12`. El servidor verifica la firma, la vigencia del certificado y la identidad del titular.

### Tecnologías

| Área | Tecnologías |
| --- | --- |
| Lenguaje y entorno | TypeScript, Node.js 24 y monorepositorio con pnpm 12 |
| Interfaz | Next.js 16 (App Router), React 19, shadcn/ui sobre Radix UI, Tailwind CSS 4 y Lucide |
| Formularios y datos | React Hook Form, Zod y TanStack Query |
| Editores | Tiptap para plantillas y sílabos, React Flow para la malla curricular |
| API | NestJS 12 sobre Express y Swagger (OpenAPI) |
| Persistencia | PostgreSQL 18 y Prisma 7 |
| Colas y límites de solicitudes | Redis 7 y BullMQ |
| Autenticación | Better Auth y Keycloak opcional |
| Archivos | MinIO, otros servicios compatibles con S3 o disco local |
| Documentos | ONLYOFFICE Docs para plantillas de Word, Collabora Online para PDF y ExcelJS para Excel |
| Correo | Nodemailer y React Email |
| Inteligencia artificial | Vercel AI SDK con DeepSeek |
| Pruebas | Vitest, Testing Library, Supertest y Playwright |
| Despliegue | Docker, Docker Compose y Dokploy |

## Estructura del repositorio

| Ruta | Contenido |
| --- | --- |
| [`apps/web/`](apps/web/) | Interfaz web |
| [`apps/api/`](apps/api/) | API, *worker*, esquema de datos y migraciones |
| [`packages/shared/`](packages/shared/) | Esquemas de validación y reglas comunes a la interfaz y la API |
| [`assets/`](assets/) | Imágenes para los documentos |
| [`docs/`](docs/) | Documentación técnica del [sistema](docs/sistema.md) |
| [`odd/`](odd/README.md) | Documentación de tareas de mayor alcance |
| [`compose.yaml`](compose.yaml) | Despliegue con Docker Compose |
| [`compose.dokploy.yaml`](compose.dokploy.yaml) | Despliegue con Dokploy |
| [`AGENTS.md`](AGENTS.md) | Directrices para trabajar en el código |
