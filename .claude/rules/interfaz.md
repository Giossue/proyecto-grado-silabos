---
paths:
  - "apps/web/src/**"
---

# Estilo de la interfaz

Reglas que el usuario pidió en las pantallas. Si una pantalla nueva las contradice, pregunta antes de seguir. Para saber cómo se hace algo, mira cómo lo hacen las demás pantallas y reutiliza sus componentes; no armes uno propio.

## Pensar en quien usa la app

- Cada cambio debe hacer la app más fácil para quien la usa. Si cambia una pantalla, actualiza también su guía y su ayuda (`screenTours.ts`, `screenHelpCatalog.json`) y comprueba que sigan diciendo la verdad.
- Ayudas, guías y avisos emergentes son cortos: pocas frases o viñetas, menos de unos 400 caracteres; un aviso emergente es una sola frase, sin explicar consecuencias. En una guía con pasos solo se muestra el primer párrafo de la ayuda, así que lo importante va en un paso.
- Una acción visible lleva icono y texto. Solo icono (con tooltip) en la columna de acciones de una tabla, en las tarjetas del constructor de la plantilla, en las tarjetas de facultades (pedido por el usuario), en el menú de tres puntos de las cabeceras con importación de Excel (Usuarios y roles, Carreras, Docentes y Malla), que guarda «Importación masiva» (pedido por el usuario), en «Historial» de la cabecera de la revisión de Coordinación y en el ícono de comentar de cada campo en el margen del PDF de esa revisión (pedidos por el usuario), y en barras angostas donde el texto no cabe.
- Cuando cambies la distribución o los botones de una pantalla, actualiza en el mismo cambio sus esqueletos de carga (contenido, número de botones de la cabecera, líneas de título y descripción), sin esperar a que lo pidan.

## Letra, espacios y alineación

- Al arreglar espaciado, columnas o disposición no cambies el tamaño ni el color de la letra. El texto de las tablas se queda en 16 px.
- Las partes de una sección del menú («Revisión», «Revisiones», «Proyecto de carrera», «Facultades y carreras») son opciones que se despliegan en el menú, cada una en su pantalla y sin pestañas. La dirección sigue al menú (`/coordinacion/revision/cola`, `/biblioteca/revision/cola`, `/admin/facultades-y-carreras/carreras`), con las páginas de detalle colgando de su opción, y una dirección que cambia deja su redirección en `next.config.ts`.
- Las pestañas de una misma pantalla usan la misma escala de letra y los mismos espacios: el contenido no se mueve al cambiar de pestaña. Mide en el navegador familia, tamaño y grosor calculados y compáralos con las pestañas hermanas. Ojo: todo `h1`–`h6` toma la letra de títulos, también dentro de un acordeón. En Configuración, toda sección usa los componentes de sección existentes, nunca un encabezado armado a mano.
- En la malla, el enlace de volver, el título, los botones, las pestañas y el selector quedan quietos, en la misma columna que las demás pantallas; solo el dibujo se desplaza y usa todo el ancho. El aviso de bloqueo va debajo del selector (en las pestañas de una carrera en Administración, debajo de lo que ya estaba), en una barra de una línea del ancho de la columna, no como franja que empuje la cabecera.
- La franja de arriba (debajo de la barra superior) es solo para el aviso del proceso de sílabos (plazo, vencido, sin proceso abierto). Todo aviso de bloqueo («Edición bloqueada», «Proceso de sílabos finalizado», proyecto de carrera bloqueado) va como barra (`ProcessLockAlert bar`) dentro de la columna, debajo de la cabecera, en todas las pantallas (pedido por el usuario, 2026-12-19).

## Listas, tablas, campos y ventanas

- Las listas para leer o marcar van en una sola columna, de arriba abajo; sin rejillas ni barras de desplazamiento anidadas. Excepciones pedidas por el usuario: los grupos del banco de opciones y los períodos del historial de Coordinación van en tarjetas en rejilla; al pulsar un período sale su tabla.
- Las listas agrupadas (materias por ciclo, por ejemplo) van a la vista, separadas con una etiqueta por grupo, sin acordeón. Solo se pliegan las secciones del constructor de la plantilla, cada copia de una tabla repetible del formulario del docente y, por pedido del usuario, los ciclos del paso «Materias» del grupo del banco de opciones (salen contraídos, con «n de m» marcadas).
- Toda tabla de lista tiene buscador, columnas ordenables, paginación y una fila que se abre con su enlace principal; sin párrafo de introducción encima ni ancho fijo. Usa el componente de tabla de la web, no el estilo del PDF (la vista previa del documento completo sí lleva estilo de documento).
- En las tablas de lista (pantalla ancha) las filas alternan el fondo: la primera en blanco y la siguiente en gris suave (`sm:even:bg-muted` en `TableRow`); las tablas del formulario del docente no lo llevan. En las tablas de lista el encabezado queda a la vista al bajar, el texto va a la izquierda y solo las cantidades a la derecha (nada centrado salvo casillas, interruptores y botones de acción). Los filtros elegidos se ven como etiquetas bajo el buscador, con su ✕ y «Quitar filtros». Con un panel lateral abierto, el botón que lo abre deja de ser el principal.
- La pantalla de revisiones de Biblioteca no lleva tarjetas de indicadores.
- Columna sin dato: «—» en gris, igual en todas las tablas; nunca «Sin paralelos», «Sin docente» y similares. En la tarjeta de celular, donde no hay títulos de columna, se deja el texto. Un estado con significado propio («Sin iniciar») no está vacío.
- En una fila pulsable, con el cursor en cualquier parte de la fila se subraya y se pinta como enlace todo su texto, no solo el enlace principal (pedido por el usuario, 2026-12-19); los chips de estado, los interruptores y los botones de acción no se subrayan. Lo común está en `apps/web/src/lib/rowActivation.ts`.
- Los campos (cajas de texto, buscadores, listas desplegables, fechas, el editor de texto, casillas y opciones) llevan todos el mismo borde `--input`, gris claro para no cargar la pantalla (pedido por el usuario, 2026-12-19; antes era gris oscuro de 3:1), y no llevan sombra, para que no parezcan botones. Los botones `outline` llevan el borde y la sombra de tablas y tarjetas. Ninguno cambia el borde al pasar el cursor; se hace con la regla global, y solo una caja armada a mano usa `border-input`. En el formulario del docente, todos los tipos de respuesta comparten fondo, borde y esquinas.
- Todo PDF se ve con el visor de PDF.js de la app (`PdfJsViewer`, o `DocumentPdf`, que lo usa): dentro de la página o, si se abre aparte, en `/visor-pdf` con `pdfViewerAddress`; nunca con el visor del navegador (pedido por el usuario, 2026-12-19).
- Las ventanas con formulario usan los componentes comunes de ventana, no se arman a mano. Una ventana con una parte para escribir y otra larga para marcar se divide y se ensancha: lo que se escribe a la izquierda y lo que se marca a la derecha, cada columna con su scroll, apiladas en celular; o va en dos pasos. Cada sección para marcar va en un recuadro con la casilla «Todos» y el conteo al pie. «Nuevo grupo» y «Editar» del banco de opciones van en una ventana de tres pasos con `StepProgress` (Contenido, Campos, Materias; pedido por el usuario entre tres propuestas, 2026-12-18; antes fueron un panel lateral y una hoja), sin conteo al pie. Las opciones van una por línea sobre su entrada de texto, y los campos, ciclos y materias son listas de casillas con el componente `CheckboxGroup` (su casilla «Todos» marca todo y, al pulsarla otra vez, lo quita, igual en campos y ciclos); las materias van agrupadas por ciclo, cada ciclo contraído y con su casilla «Todas» (marcar todas las de un ciclo lo deja como ciclo entero).

## Igual que la plantilla UEB

- Cuando se pide copiar el diseño, la referencia visual es `PlantillaUEB` en ejecución (colores, letra, estados, animaciones, logo, iconos) y se copia tal cual. Antes de decir que algo coincide, compara de una vez todos los colores, tamaños y estilos, incluido su CSS propio, y no solo lo que se señaló. Si algo no puede copiarse (letra de un paquete privado en repositorio público, legibilidad), dilo en una frase.
- El formulario del docente muestra lo que muestra la plantilla y nada más: no inventes títulos, nombres ni columnas. Las tablas llevan las mismas columnas, encabezados y orden que la del documento (si la plantilla parte «Nivel de contribución» en ALTA (A) | MEDIA (M) | BAJA (B) con una X, el formulario usa esas tres columnas). El nombre de un campo se muestra solo cuando el documento lo muestra. Antes de entregar una pantalla del formulario, compárala con la vista previa del documento y explica los cambios como «igual que la plantilla», no como ocultar o agregar.

## Vocabulario y atajos

- Lo que se abre, pausa, reanuda, prorroga o finaliza es el **proceso de sílabos**. «Periodo académico» queda solo para el periodo institucional (pantalla «Periodos académicos», sus fechas, su historial y los datos del sílabo), porque sus fechas son institucionales y no cambian.
- El usuario usa Word en español: los atajos de la hoja «Documento» siguen a Word en español en todo lo que el navegador deje (Ctrl+N y Ctrl+T son del navegador y no se pueden usar). Los atajos vigentes están en `templateOfficeKeys.ts`; toma de ahí cualquier atajo nuevo.
