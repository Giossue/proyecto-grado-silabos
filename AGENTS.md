<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Web platform

This project's Baseline target is Baseline 2024. Use the `modern-web-guidance` skill before building UI that relies on web platform features (dialogs, popovers, animations, forms, layout).

Submit buttons are never disabled to block validation: they stay enabled while fields are missing, and submitting marks each invalid field with its message and moves focus to the first one (react-hook-form + Zod). Only in-flight requests disable a button.

# Guía de agentes — Sílabos UEB

Sistema web para elaborar, revisar, aprobar y firmar los sílabos de la Universidad Estatal de Bolívar. Admite varias facultades y carreras. Este repositorio reemplaza al anterior (Laravel + Vue): la lógica se migró aquí y el comportamiento original sigue siendo la referencia cuando algo no está documentado.

## Stack

- Monorepo pnpm: `apps/web` (Next.js 16, React, shadcn/ui, Tailwind 4, TipTap), `apps/api` (NestJS, Prisma 7 con `@prisma/adapter-pg`, puerto 8000, prefijo `api/v1`, Swagger en `/api/docs`) y `packages/shared` (esquemas Zod y lógica compartida).
- La lógica de negocio vive en `apps/api/src/server/**`; los módulos Nest (`apps/api/src/modules/**`) solo la conectan.
- PostgreSQL 18 es la única fuente de verdad. Redis para bloqueos y límites, MinIO para archivos, Keycloak para el ingreso (solo autentica: el usuario debe existir en la base), Collabora (imagen propia recortada, `infra/collabora`) convierte el Word del sílabo en PDF.
- Despliegue en Dokploy (`compose.dokploy.yaml`): con cada push a `main`, GitHub compila y publica las imágenes que cambiaron (`.github/workflows/produccion.yml`) y avanza la rama `produccion`, que es la que sigue Dokploy. A `produccion` no se empuja a mano.

## Lee antes de trabajar

- Documento técnico principal: `temp/sistema.md` (stack, arquitectura, modelo de datos, API, seguridad, documentos, colas, despliegue, calidad y pendientes conocidos en §12).
- Tareas en curso o recientes: `odd/tasks/` (ver `odd/README.md`).
- Abre solo lo que la tarea necesita.

## Precedencia

1. Seguridad, privacidad e invariantes de dominio.
2. Decisiones del usuario registradas (documento ODD de la tarea, `temp/sistema.md`).
3. Comportamiento del sistema original cuando no hay decisión registrada.
4. Convenciones generales.

Si dos fuentes se contradicen, detén esa parte y pregunta. No elijas en silencio.

## Flujo de trabajo: ODD

Se trabaja con ODD (*Organic Driven Development*). Formato y reglas en `odd/README.md`.

- Un cambio pequeño y entendido no deja documento.
- Uno grande (que no se podría retomar en otra sesión sin notas) lleva `odd/tasks/<feature>.md` antes de escribir código.
- Antes de cambiar comportamiento visible, revisa si contradice una decisión previa registrada en `odd/tasks/` o `temp/sistema.md`; si es así, avisa al usuario antes de seguir.

## Verificación

Desde la carpeta de cada paquete (nunca desde subcarpetas: crea cachés que rompen pruebas):

```bash
cd apps/api && npx vitest run && npx tsc --noEmit -p .
cd apps/web && npx vitest run && npx tsc --noEmit -p . && npx eslint <rutas>
cd packages/shared && npx vitest run
```

- Proporcional al cambio: en ajustes pequeños, solo la prueba puntual.
- Mientras programa, corra solo el archivo de prueba afectado (`npx vitest run <archivo> --silent=passed-only`). Al dar el cambio por terminado (antes del commit), `pnpm test:cambios` desde la raíz (si cambió la configuración, corre todo). La corrida completa, una sola vez al cerrar una tarea grande.
- Imagen con podman, pruebas en pantalla y pruebas contra una copia de la base: solo cuando el cambio lo necesite, una vez y al final.
- Tras editar `AGENTS.md` o `.claude/rules/`, corre `pnpm check:reglas`: avisa de las rutas y archivos que nombran y ya no existen.
- Si una comprobación sigue fallando después de tres intentos de arreglo, detente y cuéntale al usuario qué falló y qué probaste, en vez de seguir intentando.
- Una prueba que falla no se omite, ni se le añaden esperas, ni se reintenta hasta que pase: busca la causa. Si no la encuentras, dilo. La excepción conocida está en «Buscar sin llenar el contexto» (`lock.test.ts`).

## Buscar sin llenar el contexto

- Primero ubique (`git grep -n` o `grep -rn` con `| head`), después lea solo el tramo (`sed -n 'A,Bp'`). No imprima archivos ni diffs completos: use `git diff --stat` y el diff del archivo que haga falta.
- Recorte las salidas (`| grep`, `| tail`). En el navegador, prefiera un script que devuelva solo los datos buscados a listados de toda la pantalla, y una sola captura para confirmar.
- Para recordar trabajo anterior: `temp/sistema.md` y el documento de `odd/tasks/` de la tarea; en Engram, buscar y abrir solo la nota que sirva.
- Una sesión por tema.
- Pruebas de punta a punta (Playwright): `E2E_PORT=3800 pnpm test:e2e` con `E2E_PASSWORD`, `E2E_P12_PASSWORD` (es la misma contraseña de las cuentas locales, porque con ella se abren los certificados de `.firmas`) y `E2E_SCRATCH_DIR`; antes detén los servidores de desarrollo y arranca Collabora (`podman start collabora-local`).
- Agregar o quitar una ruta de la API exige tocar `apps/api/src/server/http/apiRoutes.json`, el controlador Nest, `apiContract.test.ts` (conteo) y las pruebas de rutas.
- Una prueba de tiempos (`apps/api/src/server/redis/lock.test.ts`) puede fallar en la corrida completa y pasar sola.

## Restricciones de producto vigentes

- Roles: Administrador, Coordinador (por carrera), Docente y Bibliotecario (global). Una persona puede tener cualquier combinación de roles (pedido por el usuario, 2026-12-25). Administración controla todo, sin las restricciones de periodo de Coordinación.
- Un sílabo pertenece a un **paralelo** en una convocatoria de carrera (uno por paralelo y periodo). El paralelo tiene código y jornada y un solo docente activo.
- Estados del sílabo: Sin iniciar, Borrador, En revisión, Corrección solicitada y Aprobado. Sigue en «Sin iniciar» hasta que el docente escribe algo.
- Revisión en orden Docente → Coordinación → Biblioteca → firma final del docente, con firma electrónica en el navegador (`.p12`). Una corrección de Coordinación o de Biblioteca vuelve al docente y su reenvío empieza otra vez en Coordinación. Una revisión enviada o aprobada congela su contenido y su definición de plantilla (no se migra: tiene huella).
- Plantilla: una sola, sin versiones, solo datos. Su JSON (exportar e importar) está en español y en forma corta; la importación acepta también el formato anterior en inglés. La plantilla base es `apps/api/src/server/configuration/officialTemplate.json`. Los estilos viven solo en `documento`.
- La plantilla decide una sola vez quién llena cada campo («¿Quién lo llena?»): **Nadie (texto fijo)** (`institucional`) o **Docente** (`carrera` con la clave en `teacher_fields`, `campos_docente` en el JSON). Al guardar, todo campo que no es texto fijo va a `teacher_fields`. Al docente, lo que no puede tocar le sale «Bloqueado: Este campo no requiere cambios».
- Proyecto de carrera: Coordinación ya no escribe campos del sílabo. Arma el banco de opciones de la carrera (`opciones_banco_carrera`), que el docente pega con «Opciones» y puede cambiar, y sube los documentos de apoyo. Un valor antiguo del proyecto de carrera por materia no se usa (`profileTemplates` arma lo del docente solo con la plantilla), y lo que el docente ya tiene en sus sílabos no se borra.
- Coordinación no pausa: la malla y el proyecto de carrera se editan antes de abrir y con el proceso abierto. Durante la pausa de Administración, Coordinación puede editar la malla y el banco de opciones del proyecto de carrera; el proceso finalizado bloquea el proyecto de carrera, salvo para Administración. Un cambio que devuelva sílabos enviados o aprobados a borrador pide confirmación (`confirm_purge`).
- El docente edita su sílabo solo con el periodo y la convocatoria de su carrera abiertos.
- Toda migración que reescriba la plantilla debe guardar y restaurar `plantilla_silabo.plantilla_modificada_en`; si no, al reanudar se rehacen los sílabos y se avisa a los docentes.
- Las confirmaciones son directas: no se piden frases escritas.
- El ingreso será solo con Keycloak, sin invitaciones ni contraseñas, pero recién cuando el usuario diga que terminaron las pruebas en local. Hasta entonces se mantienen el ingreso con contraseña y el cliente de Keycloak para localhost; para probar sin Keycloak basta `KEYCLOAK_ENABLED=false` en la API. Al final: crear el primer Administrador por correo con un script, quitar invitaciones, recuperación y cambio de contraseña con sus tablas, y preguntar si se deja una cuenta local de administrador de emergencia. El grupo Administrativos nunca da un rol automáticamente.
- El README y la tesis describen el sistema actual (qué es, cómo funciona, arquitectura y stack), sin mencionar Laravel ni una versión anterior y sin sección de «Pendiente». Los documentos técnicos internos no siguen esta regla.

## Reglas de implementación

- Una regla nueva en `AGENTS.md` o `.claude/rules/` se añade cuando el usuario repite la misma corrección en al menos dos cambios distintos, con su porqué; una corrección única no se convierte en regla. Lo que ya no aplique se quita.

- No escribas comentarios en el código. Solo se admiten anotaciones que lee una herramienta (tipos, `eslint-disable`, `@ts-expect-error`).
- Interfaz en español, con componentes shadcn. El título de la pestaña es siempre «Sílabos UEB».
- Alcance por registro en el servidor: ocultar un botón no concede ni quita permisos.
- Esquema de base en español (`<tabla>_<cols>_fk/_unica/_idx/_check`, `creado_en` y `actualizado_en` por trigger). No edites migraciones aplicadas: agrega una nueva SQL en `apps/api/prisma/migrations/`.
- No registres secretos ni datos personales en logs. Las credenciales van solo en `.env.local`; nunca las muestres ni las subas.

## Control de versiones

- Cambios pequeños y coherentes, con commit `tipo(alcance): asunto` en español.
- Se trabaja en `main`. El agente hace los commits al terminar un cambio verificado, en rebanadas pequeñas y solo con sus archivos (`git add` por ruta, nunca `-A`). El push lo hace el usuario: no se empuja sin que lo pida.
- Puede haber otra sesión o el usuario trabajando en el mismo árbol: revisa `git status` y no reviertas ni mezcles cambios que no sean tuyos.
