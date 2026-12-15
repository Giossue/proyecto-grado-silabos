---
paths:
  - "apps/web/src/**"
---

# Estilo de la interfaz

Reglas que el usuario pidió en las pantallas. Cada una dice por qué existe; si una pantalla nueva las contradice, pregunta antes de seguir.

## Pensar en quien usa la app

- Cada cambio debe hacer la app más fácil para la persona que la usa. Si cambia una pantalla, actualiza también su guía (`driver.js`, `screenHelpCatalog.json`, `screenTours.ts`) y compruébala.
- Ayudas, guías y avisos emergentes son cortos: pocas frases o viñetas, menos de unos 400 caracteres; un toast es una sola frase, sin explicar consecuencias. Una guía de pantalla con pasos muestra solo el primer párrafo de la ayuda, así que lo importante va en un paso.
- Una acción visible lleva icono y texto. Solo icono (con tooltip) en tres sitios: la columna de acciones de una tabla, las tarjetas del constructor de la plantilla (Duplicar, Eliminar, Más) y barras angostas donde el texto no cabe (con el texto en `sr-only`, patrón `data-labeled-tool`).

## Letra, espacios y alineación

- No cambies el tamaño ni el color de la letra al arreglar espaciado, columnas o disposición. El texto de las tablas se queda en 16 px. Si copiar la letra de la plantilla UEB parece conveniente, pregunta antes.
- Las pestañas de una misma pantalla usan la misma escala: títulos de sección con la letra de títulos (Argentum, `text-base`, 500), descripciones con la normal (Inter, `text-sm`, muted), etiquetas (500) y ayudas del cuerpo (400) en `text-base`. Todo `h1`–`h6` toma Argentum (`globals.css`), también dentro de un `AccordionTrigger`. Mide en el navegador familia, tamaño y grosor calculados y compáralos con las pestañas hermanas.
- El contenido no debe moverse al cambiar de pestaña. En Configuración toda sección usa `SettingsSection` (fija) o `SettingsAccordionSection` (plegable), con «Guardar» dentro; nunca un encabezado armado a mano.
- Cuando el contenido es más angosto que la página (como la malla centrada), todo lo que va encima (enlace de volver, título, pestañas, botones) queda al raz de sus dos bordes, también en la vista de Administración.

## Listas, tablas y campos

- Las listas de elementos para leer o marcar van en una sola columna, de arriba abajo (`flex flex-col`), sin rejillas ni barras de desplazamiento anidadas.
- Las listas agrupadas (materias por ciclo, por ejemplo) van a la vista, separadas con una etiqueta por grupo, sin acordeón. Se pliegan solo dos cosas: cada sección del constructor de la plantilla y cada copia de una tabla repetible del formulario del docente.
- Toda tabla de lista lleva `ClientFilterBar` (buscador), `SortableHead` en sus columnas, `TablePagination` y una fila que se abre con su enlace principal (`clickableRowClass` + `rowButtonClass`). Sin párrafo de introducción encima ni ancho fijo. Un encabezado sin orden mide lo mismo que uno ordenable. Usa `components/ui/table`, no el estilo del PDF (`appTableOptions` con `FreeTextContent`); la vista previa del documento completo sí lleva estilo de documento.
- Columna sin dato: «—» en gris (`text-muted-foreground`), igual en todas las tablas; nunca «Sin paralelos», «Sin docente» y similares. En la tarjeta de celular, donde no hay títulos de columna, se deja el texto. Un estado con significado propio («Sin iniciar») no está vacío.
- Fila pulsable: su enlace principal se subraya con el cursor en cualquier parte de la fila (`group-hover/row:underline`, ya incluido en `rowLinkClass` y `rowButtonClass`); los demás enlaces, solo bajo el cursor. Nunca dos subrayados a la vez. Las tarjetas que se abren usan `clickableCardClass` y `cardTitleClass`. Todo está en `apps/web/src/lib/rowActivation.ts`.
- Campos: fuera del formulario del docente, todos los campos y botones `outline` llevan el borde y la sombra de tablas y tarjetas, y no cambian al pasar el cursor; se hace con una regla en `globals.css`, no con clases por pantalla. Casillas, botones de opción e interruptores conservan su borde oscuro. En el formulario del docente, todos los tipos de respuesta comparten fondo, borde y esquinas (`SAME_FIELDS` en `SyllabusTeacherForm.tsx`).
- Ventanas con formulario: usa `FormModal` o `FormDialog` con `FormDialogActions` al pie; no armes `DialogContent`, `DialogHeader` y `DialogFooter` a mano. Las casillas son `Field orientation="horizontal"` + `Checkbox` + `FieldLabel htmlFor`. Una ventana con parte para escribir y parte larga para marcar usa `FormDialog` con `wide` y `fit`: lo que se escribe a la izquierda, lo que se marca a la derecha, cada columna con su scroll (`ownScroll` y un `ScrollArea` por columna), apiladas en celular. Cada sección para marcar va en un recuadro con la casilla «Todos» en la cabecera y el conteo al pie.

## Esqueletos de carga

Cuando cambies la distribución o los botones de una pantalla, actualiza en el mismo cambio sus esqueletos: `LoadingSkeleton`, los `actionsSkeleton` de `PageFrame` y el respaldo de `next/dynamic` (contenido, cantidad de botones de la cabecera y líneas de título y descripción).

## Igual que la plantilla UEB

- Cuando se pide copiar el diseño, la referencia visual es `PlantillaUEB` en ejecución (colores, letra, estados, animaciones, logo, iconos) y se copia tal cual. Si el pedido es solo arreglar espaciado, columnas o disposición, no cambies la letra (ver «Letra, espacios y alineación»). Antes de decir que algo coincide, compara de una vez todos los colores, tamaños y estilos, incluido el CSS propio de la plantilla en `src/app/globals.css`, no solo lo que se señaló. Si algo no puede copiarse (letra de un paquete privado en repositorio público, legibilidad), dilo en una frase.
- El formulario del docente muestra lo que muestra la plantilla y nada más: no inventes títulos, nombres ni columnas. Las tablas llevan las mismas columnas, encabezados y orden que la tabla del documento (si la plantilla parte «Nivel de contribución» en ALTA (A) | MEDIA (M) | BAJA (B) con una X, el formulario usa esas tres columnas). El nombre de un campo se muestra solo cuando el documento lo muestra (`labelShown` en `apps/web/src/lib/syllabusForm.ts`). Antes de entregar una pantalla del formulario, compárala con la vista previa del documento y explica los cambios como «igual que la plantilla», no como ocultar o agregar.

## Vocabulario y atajos

- Lo que se abre, pausa, reanuda, prorroga o finaliza es el **proceso de sílabos**. «Periodo académico» queda solo para el periodo institucional (pantalla «Periodos académicos», sus fechas, su historial y los datos del sílabo), porque sus fechas son institucionales y no cambian.
- El usuario usa Word en español: los atajos de la hoja «Documento» siguen a Word en español en todo lo que el navegador deje (Ctrl+N y Ctrl+T son del navegador y no se pueden usar). Los atajos vigentes están en `templateOfficeKeys.ts`; toma de ahí cualquier atajo nuevo.
