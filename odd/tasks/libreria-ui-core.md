# Librería de la UEB (`@ueb-development/ui-core`)

Reutilizar la librería de la guía de estilos de la UEB en vez de copiarla a mano, migrando por partes.
Rama: main (commits locales, sin push). Pruebas: vitest en `apps/web`. Entrega: un commit por parte.

## Specs

- S1 — «estás haciendo uno desde cero o estás retulizandolo? porque la idea es reutilizar o no puedes decargar la plantilla y ahi usarlo?» y la opción elegida «Instalar y migrar por partes (Recomendado)»: instalar `@ueb-development/ui-core` desde el registro de GitHub de UEB-DEVELOPMENT y usar sus componentes en lugar de los propios, por partes.
- S2 — Credenciales: «Puedes entrar al repositorio, las credenciales están acá @…/temp/keycloack.md». El token (`TOKEN_NPM_CARRERA_SOFTWARE`) va solo en el `~/.npmrc` del usuario o en una variable de entorno; nunca en el repositorio, commits ni respuestas.
- S3 — Primera parte: la barra lateral, empezando por la cuadrícula del pie («lo que tiene en el menu ese fondo de cuadrícula como que no se ve igual al de la plantilla»).
- S4 — Se conservan las diferencias aprobadas con la plantilla (2026-12-12, «si es solo dejemoslo» y «dejalo nomás»): letra al 115 %, fondo `#ebedef`, tarjetas y ventanas sin blanco puro, tema oscuro propio; y lo pedido en esta sesión: campos y botones con borde como las tablas, pie con «Copyright © año» y «Carrera de Software».
- S5 — Supuesto: versión 1.0.0, la más reciente del registro. La plantilla local que mira el usuario usa la 0.8.0.

## Tasks

- [x] T1 (S1, S2, S4, S5) — en línea (mismo commit que T2): instalar la librería, registro del ámbito en `.npmrc` del proyecto, hoja de estilos de la librería cargada antes de la propia, documentación del token para desplegar.
- [x] T2 (S3, S4) — en línea: barra lateral con el `Sidebar` de la librería.
- [ ] T3 — pendiente: siguientes componentes, uno por commit, a definir con el usuario.

## Log

- L1 (2026-12-12) — «estás haciendo uno desde cero o estás retulizandolo? porque la idea es reutilizar o no puedes decargar la plantilla y ahi usarlo?». Respuesta: se reutilizaban los componentes propios copiando a mano los valores; la librería no se instaló el 2026-11-29 (decisión del agente) por pedir token al desplegar. El usuario eligió «Instalar y migrar por partes (Recomendado)».
- L2 (2026-12-12) — El token del archivo da acceso al registro: versiones 0.7.0, 0.8.0, 0.9.0 y 1.0.0. Guardado en `~/.npmrc` (permisos 600). La librería usa Base UI e iconos Tabler; la app usa Radix y Lucide (Lucide fue pedido en guia-diseno-ueb L7).
- L3 (2026-12-12) — T1 y T2 juntas: cargar solo la hoja de la librería daba a todas las opciones del menú el efecto de la activa (sus reglas esperan su `Sidebar`). Hecho:
  - instalada la 1.0.0;
  - `.npmrc` del proyecto con el ámbito;
  - `globals.css` importa la hoja de la librería primero;
  - `components/ui/sidebar.tsx` y `public/sidebar-grid.svg` borrados;
  - `NavMain` y `NavFooter` usan `render` en vez de `asChild`;
  - `AppShell` recuerda el estado plegado con la cookie;
  - quitada la copia propia del efecto de la opción activa y de la opacidad de la cuadrícula.

  Comprobado:
  - pruebas: `web` 1692 y `tsc` sin errores;
  - capturas: fuera de la barra solo cambia el ícono de plegarla;
  - barra plegada: recuerda su estado y muestra el texto emergente;
  - celular: el menú se abre.

  Riesgo: item 5 (dependencia nueva que pide token al instalar y desplegar) e item 3 (hoja global compartida).
- L4 (2026-12-12) — Revisión independiente de `3b5316f`. Sin secretos en el repositorio. La compilación de producción pasa, en una copia limpia (la caché de Turbopack en `apps/web/.next` daba CSS viejo). El archivo de bloqueo está al día. Un bloqueo, corregido: la regla de títulos de la librería ponía Argentum Sans a los títulos de la hoja del sílabo y de los editores; ahora heredan la letra del documento. Avisos corregidos:
  - ruedas de carga con `data-slot="spinner"`, porque con movimiento reducido se detenían;
  - `--ueb-font-sans` apunta a Inter Variable;
  - `--font-scale: 1.15` propio, porque la librería lo pone en 1;
  - borrada la regla muerta `[data-active="true"]`.

  RED en `globals.library.test.ts`. `web` 1696 pruebas. En pantalla: hoja en Arial, títulos en Argentum Sans, texto en Inter Variable, base de 18,4 px. Avisos sin cambiar: hoja de estilos más pesada (de 221 KB a 533 KB); Ctrl+B en las pantallas de trabajo no lee la cookie; la librería depende de que pnpm eleve Tailwind.
- L5 (2026-12-12) — «El botón de accesibilidad podemos ponerlo como el de la plantilla, para quitarlo del header». Desde 640 px, botón redondo flotante abajo a la derecha (como `AccesibilityToolbar position="bottom-right"` de la plantilla), y el panel se abre hacia arriba; en celular sigue en la barra de abajo. Se conserva el panel propio en vez del de la librería: guarda en el navegador, empieza en 115 % y trae las protecciones de privacidad de la lectura en voz alta. El de la librería empieza en 100 % y guarda en una cookie compartida del dominio. Revierte lo de `0412281` («sin botones flotantes») solo para la accesibilidad. Riesgo: ninguno.
- L6 (2026-12-12) — «En el menú sale como con un difuminado, por qué?», «que version estás viendo?» y «pero tenemos que usar la ultima pues». El difuminado es el velo de la cuadrícula de la 1.0.0; la plantilla local tenía la 0.8.0. Se actualiza la plantilla local (`temp/libreria-ueb/PlantillaUEB`, fuera de git) a la 1.0.0; copia de su `package.json` y `package-lock.json` en el borrador de la sesión. Ahora las dos barras muestran la misma cuadrícula con velo. La capa es más alta en la app (331 px frente a 288) por la letra al 115 %. Riesgo: ninguno.
- L7 (2026-12-12) — «usemos la pagina 404 que tiene la plantilla», «pero si se e muy diferente», «Pero dime, cual está viendo? porque en la plantilla sale diferente» y «Esta usa http://localhost:3100/error-404». Primero se copió `not-found.tsx` de la plantilla; el usuario se refería a `/error-404`, que es otra página. Quedó la de `/error-404`, con estos cambios:
  - el fondo es `bg-sidebar`, el azul noche `#051729` (en la librería, `--primary` es ese azul; en la app, `--primary` sigue siendo el azul propio);
  - el pie dice «Carrera de Software»;
  - el título se lee «404 Página no encontrada»;
  - el botón es un enlace (el patrón de la plantilla, `Button render`, lo anunciaba como botón).

  Revisado lado a lado con la plantilla. Riesgo: ninguno.
- L8 (2026-12-12) — «No era que quites el tooltip de acá». El `SidebarTrigger` de la librería no trae texto emergente y se anuncia con un texto oculto en inglés, «Toggle Sidebar». Ahora va dentro del `Tooltip` de la librería, con nombre «Ocultar menú» o «Mostrar menú» según el estado, como antes de `3b5316f`. Revisado en pantalla. Riesgo: ninguno.
- L9 (2026-12-12) — «cuando oculto el menu como que el contenido del header como que no se acomoda». Al plegar, la barra superior bajaba de 4rem a 3rem (`--app-header-compact-height`) y el escudo del menú quedaba más abajo que ella. Ahora la barra conserva su alto y el escudo queda centrado. Prueba en `globals.sidebar.test.ts`; revisado en el navegador sin interfaz, abierto y plegado. Riesgo: ninguno.
- L10 (2026-12-12) — «el chip de  días podemos ponerlo en otra parte, pensaba como en el medio abajo del titutlo de silabos UEB»; después «Queda feo, pero tampoco quiero ponerlo a la derecha porque ya hay demasiados elementos» y «TAmpoco queda» (a la izquierda). Eligió «Franja bajo la barra». El chip salió de la barra (`DeadlineChip` borrado); la franja `RoleDeadlineBanner` se ve en todas las pantallas, lleva `data-tour="deadline"` y, en pausa, avisa con un mensaje emergente al pulsar algo bloqueado. Pruebas en `RoleDeadlineBanner.test.tsx`, `PauseBlockZone.test.tsx` y `AppSidebarLayout.test.tsx`; suite web 1686 verde. Riesgo: ninguno.
- L11 (2026-12-12) — «Ahora en los driverjs me dijeron que tratemos de que cuando le de click empiece como tal con el tutorial, porque acá empieza pero no señala nada». La guía ya no abre con el texto de la pantalla sin señalar nada: empieza en el primer paso visible; el texto completo solo sale si no hay ninguno. Prueba en `ScreenHelpButton.test.tsx`. Riesgo: ninguno.
- L12 (2026-12-12) — «en todos los roles si viste?». El cambio de L11 es el mismo botón para todos los roles. Al revisar en los navegadores de Docente, Coordinación y Biblioteca (solo lectura) apareció un fallo previo: «Historial» (docente y biblioteca) y «Marcar todo» (avisos) buscaban `page-actions`, pero esos botones están en `page-tools`, así que esos pasos se saltaban. Ahora señalan `page-tools`. Prueba en `screenTours.test.ts`; suite web 1687 verde. Riesgo: ninguno.
