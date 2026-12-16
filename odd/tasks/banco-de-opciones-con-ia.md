# Banco de opciones con IA

Coordinación pide a la IA (DeepSeek) que lea documentos y proponga grupos para el banco de opciones de su carrera: nombre, opciones y dónde aparecen. Revisa la propuesta y solo se guardan los grupos que acepta. Rama: main. Pruebas: vitest.

## Specs

- S1 — Pedido (2026-12-15, textual): «ok, ahora podemos agregar un bot que lea documentos y cree propuesta con el nombre del grupo las opciones y donde puede aparecer?».
- S2 — Respuestas (2026-12-15): documentos «Las dos» (documentos de apoyo ya subidos o un archivo subido en la ventana, que no queda como documento de apoyo); forma «Un botón que propone (Recomendado)»; propuesta «Revisar y elegir (Recomendado)»; quién «Solo Coordinación».
- S3 — Botón «Proponer con IA» en el banco de opciones de Coordinación (no en la vista de Administración). Mismo bloqueo que el banco (proceso finalizado).
- S4 — Ventana (L5): una sección «¿Qué debe leer la IA?» con los documentos de apoyo para marcar (si hay) y el recuadro para subir un archivo; «Indicaciones» obligatorias (L6), con el ejemplo dentro del cuadro; «Proponer». Mientras la IA trabaja, se ve que está trabajando.
- S5 — La propuesta: grupos con nombre, opciones y campos de la plantilla donde aparecen (solo destinos válidos de `optionTargets`). Cada uno se marca o desmarca y se puede editar antes; «Agregar N grupos» guarda solo los marcados con las mismas reglas del banco.
- S6 — Sin IA configurada, el botón avisa que no está disponible (no inventa propuestas).
- S7 — Datos (aprobado por el usuario, 2026-12-15: «Sí, agregar carrera_id (Recomendado)»): sin tablas nuevas. `sesiones_ia` gana `carrera_id` (la sesión es de un sílabo, de la plantilla o del banco de una carrera, exactamente uno). El pedido es un mensaje `usuario` (`entrada`: documentos, archivo temporal, indicación) y la propuesta, la respuesta `asistente` (`grupos`) en `mensajes_ia`, con sus estados y `codigo_error`.
- S8 — Diseño: `POST coordination/option-bank/proposals` (multipart: `documents[]`, `file`, `request`) valida, guarda el archivo temporal, crea los mensajes y encola `ProposeOptionBankJob` (cola `ia`); responde 202 con `{ proposal: { id, state } }`. `GET coordination/option-bank/proposals/{proposal}` devuelve `{ proposal: { id, state, groups, error } }`, solo al que la pidió. El trabajo junta el texto (fragmentos de los documentos de apoyo y el archivo leído como un documento de apoyo), lo recorta, llama a DeepSeek con una sola herramienta `proponer_grupos` y guarda los grupos depurados (destinos válidos, límites del banco). El archivo temporal se borra al terminar. Aceptar usa el `POST coordination/option-bank` de siempre por cada grupo.

## Tasks

- [x] T1 — Explorar IA, cola, documentos de apoyo y extracción de texto; fijar el diseño en este documento (S7, S8).
- [x] T2 — Servidor: migración, rutas, trabajo en la cola `ia`, prompt y validación de la respuesta, pruebas (`optionBankProposer.test.ts`, `optionBankProposal.test.ts`, registro y contrato). En línea.
- [x] T3 — Web: botón, ventana, propuesta, pruebas (`OptionBankProposalDialog.test.tsx`, página). En línea.
- [x] T4 — Ayuda, guía, `temp/sistema.md`, prueba en pantalla con DeepSeek real.

## Log

- L1 (2026-12-15) — Pedido original: ver S1. Respuestas: ver S2.
- L2 (2026-12-15) — La regla de base de datos pide usar `sesiones_ia` y `mensajes_ia`; el usuario aprobó agregar `carrera_id` a `sesiones_ia` (S7).
- L3 (2026-12-15) — Prueba en pantalla (Coordinador, local, DeepSeek real) con un PDF de perfil de egreso subido en la ventana: en unos 20 s propuso 3–4 grupos con campos correctos (habilidades blandas, metodología). Encontrado y corregido: el «Siguiente» de la ventana de edición disparaba también el envío de la revisión (el evento sube por el árbol de React); la ventana de edición quedó fuera del formulario y su envío ya no se propaga. Grupos de prueba borrados de la base local. Pendiente al subir: aplicar la migración en producción.
- L4 (2026-12-15) — El usuario propuso hacerlo tipo chat y luego lo descartó (textual: «No no, mejor no chat»).
- L5 (2026-12-15) — Corrección del usuario (textual): «pero si mejoremos esto, más fácil de entender y mejor uso de texto, porque apenas entro y hay muchas cosas». Una sola sección para lo que lee la IA, sin descripciones de más ni aviso cuando no hay documentos; el ejemplo va dentro del cuadro. Que el archivo no se guarda pasó a la ayuda de la pantalla.
- L6 (2026-12-15) — Corrección del usuario (textual): «lo de que busca no debe ser opcional, y pon indicaciones». El campo se llama «Indicaciones» y es obligatorio en la pantalla y en el servidor; el texto a la IA dice «Indicaciones de Coordinación». Las «cosas en negro» eran el tamaño forzado que dejó la prueba en celular en el navegador de Coordinador; se abrió la pantalla en una pestaña nueva.
