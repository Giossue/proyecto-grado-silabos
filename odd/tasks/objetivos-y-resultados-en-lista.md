# Objetivos específicos y resultados de aprendizaje en lista

Los objetivos específicos (punto 3) y los resultados de aprendizaje (punto 4) pasan de texto libre a una lista de entradas, con ayuda en cada una; hay tantos resultados como objetivos, y los resultados se copian solos a las unidades del punto 6, donde se pueden editar. Rama: main; el usuario decide commit y push. Va después de `banco-de-opciones.md`.

## Specs

- S1 — Pedido (2026-12-02, textual): «Otra cosa que me pidieron: la cantidad de resultados de aprendizaje de la asignatura son los mismos que los objetivos especificos [captura] y los resultados de aprendizaje serían como un copy paste acá [captura del punto 6, fila «Resultados de aprendizaje» de la unidad 1]».
- S2 — Respuestas del usuario (2026-12-02, textuales):
  - Sobre qué hacer si no coinciden: «ahí sería como un tipo de campo diferente me imagino, como un tipo de entrada con opciones, o sea no sé como explicar, no es del todo tiptap, sino que con entradas, así controlaríamos y pondríamos el mensaje de ayuda en el campo».
  - Sobre el punto 6: «ahí sería un copypaste automático, pero con la opcion de editar».
- S3 — Supuestos del agente, que el usuario puede corregir:
  - Punto 3 «Objetivos específicos» y punto 4 «Resultados de aprendizaje» son listas de entradas de texto (una por objetivo o resultado), definidas en la plantilla con su texto de ayuda; se pueden agregar y quitar entradas.
  - (Reemplazado por S4.) Las dos listas se editan por separado; si no tienen la misma cantidad de entradas, no se puede enviar.
  - En el punto 6, la fila «Resultados de aprendizaje» de la unidad N se llena sola con el resultado N del punto 4 mientras el docente no la haya cambiado; el docente la puede editar.
  - El documento imprime las listas con viñetas, como hoy.
- S4 — Usuario (2026-12-02, textual, sobre la lista de resultados con «Agregar resultado» y el aviso «Hay 1 resultado y 4 objetivos; deben ser la misma cantidad.»): «yo diría que se cree la misma cantidad de resultados que la de objetivos y que no deje editar la cantidad». La lista con `misma_cantidad_que` tiene siempre tantas entradas como la lista referida: al agregar un objetivo se agrega un resultado vacío en la misma posición, al quitar el objetivo N se quita el resultado N; la lista de resultados no tiene «Agregar resultado» ni papeleras. Al abrir un sílabo con menos resultados que objetivos se completan con entradas vacías. Si hay más resultados que objetivos (dato anterior), los sobrantes muestran su papelera hasta igualar.

## Diseño (T2)

- Plantilla (todo sale de ella): los puntos 3 y 4 pasan de `parrafo` a `tabla_definida` con tablas nuevas `objetivos_especificos` (campo `objetivos`) y `resultados_aprendizaje` (campo `resultados`): cada una es una `lista` con `elemento` `texto largo` con `ayuda`, `minimo` 1, `maximo` 8 (como las unidades), `inicial` 1; el documento las imprime con viñetas.
- Propiedades nuevas de la notación (opcionales): en una `lista`, `"misma_cantidad_que": "<clave_campo>/<ruta>"`; en una hoja de texto, `"copiar_de": "<clave_campo>/<ruta>"`. La ruta es la misma que usa el banco de opciones (`optionTargetId` en `packages/shared/src/lib/optionBank.ts`). Internamente: `sameCountAs` y `copyFrom`.
- La lista `resultados` lleva `misma_cantidad_que: "objetivos_especificos/objetivos"`; la columna `unidades.resultado` lleva `copiar_de: "resultados_aprendizaje/resultados"`.
- Envío: `draftValidation.ts` agrega el error `cantidad_distinta` cuando las cantidades no coinciden.
- Copia (web): al cambiar el resultado N, la celda «Resultados de aprendizaje» de la unidad N toma el texto nuevo si estaba vacía o igual al texto anterior del resultado N; si el docente la cambió, no se toca. Solo unidades que existen.
- Lo ya escrito: al adaptar a la plantilla, un texto libre anterior en un campo que ahora es una lista de `elemento` se parte en entradas (un párrafo o ítem de lista por entrada), como `legacyUnits.ts`.

## Tasks

- [x] T1 (explorador) — Mapa: tipos de dato de lista en la plantilla, cómo se guardan los puntos 3, 4 y 6 hoy y qué pasa con lo ya escrito.
- [x] T2 (inline) — Diseño (ver «Diseño (T2)»).
- [x] T3a (escritor, en paralelo con T3b; motivo: dos unidades independientes) — API y plantilla: notación `misma_cantidad_que`/`copiar_de`, plantilla oficial, error `cantidad_distinta`, conversión de texto anterior, impresión con viñetas, destinos del banco, documentación.
- [x] T3b (escritor, en paralelo con T3a) — Web: copia automática y editable del resultado N a la unidad N, lista con ayuda en el formulario.
- [x] T3c (escritor; motivo: respaldo de contexto) — S4: la cantidad de resultados sigue a la de objetivos y no se edita.
- [ ] T4 — Navegador y verificación.

## Log

- L1 (2026-12-02) — Pedido y respuestas: ver S1 y S2.
- L2 (2026-12-02) — Mapa (explorador): puntos 3 y 4 son `parrafo` (`officialTemplate.json:1776-1801`); punto 6 guarda `attrs.value.unidades[N].resultado`; ya existe `lista` con `elemento` y `ayuda` (`templateShortForm.ts:363-379`, `BlockForm.tsx:541`); las reglas de bloque no ven otros campos; `adaptToTemplate` (`inProgressWork.ts:388`) descarta valores que ya no encajan. Diseño en «Diseño (T2)».
- L3 (2026-12-02) — T3b hecho (escritor): `packages/shared/src/lib/blocks/linkedLists.ts` (`copiedDocuments`), copia en `updateValue` de la página del docente, lista de textos abierta en `BlockForm` («Objetivo 1», ayuda, «Agregar objetivo», «Opciones», aviso de cantidad), `LinkedListsContext.tsx`. Shared 199, página 69, web 1680 (+1 falla de `screenTours.test.ts` corregida quitando el paso nuevo), tsc limpio. La copia ocurre solo al cambiar un resultado.
- L4 (2026-12-02) — T3a hecho (escritor): notación `misma_cantidad_que`/`copiar_de` (`templateShortForm.ts`, `blockDefinition.ts`, `blockLinks.ts`, `plantilla.schema.json`), plantilla oficial con las listas, error `cantidad_distinta`, `textToList.ts` en `adaptToTemplate` y en el ensayo de impacto, `walk.ts` cuenta el texto de alias como escrito. Ajustes inline: destinos en `optionBank.test.ts`; `TemplateLayoutDesigner.test.tsx` separa las dos listas (el diseñador manda a «Código»). Suites: API 3040/3040, web 1689 (2 fallas del diseñador corregidas, archivo 19/19), web tsc limpio. Plantilla aplicada en local (pausa, guardado, reanudar con `confirmar_rehacer`; impacto: 2 en curso, 2 conservan): Álgebra lineal quedó con 4 objetivos y 1 resultado; el navegador del docente muestra «Objetivo 1…4» con su papelera.
- L5 (2026-12-02) — Usuario: «yo diría que se cree la misma cantidad de resultados que la de objetivos y que no deje editar la cantidad». Ver S4; T3c abierta.
- L6 (2026-12-02) — T3c hecho (escritor): `followEntries`, `linkedDocuments` y `paddedDocuments` en `linkedLists.ts`; la página aplica cambio de cantidad y copia en cadena (objetivos → resultados → unidades) y completa al abrir; resultados sin «Agregar» ni papeleras salvo sobrantes antiguos. Shared 207, web 1692 (4 omitidas), tsc limpio, operations 94. Navegador (local): Álgebra lineal muestra «Resultado 1…4» sin botones. Límite conocido: si hay objetivos con el mismo texto (por ejemplo vacíos), quitar uno quita el resultado de la primera posición distinta.
- L7 (2026-12-02) — Usuario: «pushea y migra porfa, sin perder las cosas de los docentes en produccion». Commit `076aa75` subido; plantilla de producción = la de producción con las tablas `objetivos_especificos`, `resultados_aprendizaje`, `unidades`, las secciones `objetivos` y `resultados` y `campos_docente` de la oficial (se conservan sus etiquetas propias «1.1 Datos», «11.1 Básica», «11.2 Complementaria»); pausa, impacto (3 en curso, 3 conservan, 0 vuelven a borrador), guardado, reanudar. Comparación de texto con la copia previa: un objetivo perdido en un sílabo (párrafos con solo U+00A0 contaron como entradas y el tope de 8 cortó el último); devuelto en producción con UPDATE de esa fila; luego 57/57 campos con el mismo texto. Arreglo en `textToList.ts`: espacios de no separación y de ancho cero cuentan como vacío y lo que pasa del máximo se junta en la última entrada (pruebas en `adaptKeepsText.test.ts`; API 3041/3041). Pendiente para los docentes: textos pegados de PDF quedaron con una línea por entrada (un objetivo partido en dos); se unen a mano.
- (2026-12-02) — Ajustes del formulario docente subidos en `feb4e84`: ayuda por campo (`ayuda`) usada en Correquisitos, entradas con el estilo de los editores, celdas de tabla que crecen hacia abajo con columnas fijas, unidades solo «Unidad N», sin etiquetas visibles en objetivos y resultados, accesibilidad en 115 % y verde de horas completas. Producción: ayuda agregada a la plantilla (pausa, impacto 3 en curso / 0 pierden / 0 a borrador, guardado, reanudado); los 57 textos de los 3 borradores quedaron iguales; el sílabo `sin_iniciar` se rehízo.
