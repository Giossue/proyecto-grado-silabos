# Chat del asistente con componentes de shadcn

El chat del docente deja de usar piezas propias donde shadcn/ui ya tiene una: los pasos, el desplazamiento, los mensajes y el cuadro para escribir. El formato de la respuesta lo dibuja `react-markdown`, con tablas. Rama: main. Pruebas: vitest (API, web y shared) y una copia aislada en el navegador.

## Specs

- S1 — Pedido del usuario (2026-12-24), textual: «una duda, tú usas: https://elements.ai-sdk.dev/components/chain-of-thought para el agente??»; «quisiera que revises el resto [capturas de la lista de componentes] y vayas viendo que utilizamos, porque nosotros creamos desde cero todo, pero no siempre eso es buena opción»; «ok, entonces quedemonos con react markdown y usemos directamente de shadcn».
- S2 — Pasos. Lo que el asistente consultó no desaparece al llegar la respuesta: queda plegado en una línea dentro de ella («Consulto el sílabo y los documentos de apoyo»; ver L8) y al abrirla dice qué hizo y sobre qué: campos, ciclo, documentos, búsquedas y páginas. Mientras trabaja, la lista está abierta y se ven los segundos. Lo mismo ve Administración en el historial. Componente `Trace` de shadcn.
- S3 — Desplazamiento. Una respuesta larga se lee desde el principio: la pregunta queda arriba y la respuesta empieza debajo. Componente `Message Scroller` de shadcn, sin seguimiento automático, porque la respuesta llega completa.
- S4 — Formato. `react-markdown` con `remark-gfm` en lugar del lector propio; la IA ya puede usar tablas para datos cortos. No se dibujan HTML ni imágenes, y una dirección escrita en el mensaje queda como texto. Se carga al abrir el asistente, no con la pantalla.
- S5 — Cuadro para escribir. Enter envía y Mayús+Enter baja de línea; en pantallas táctiles, Enter baja de línea. El botón «Enviar» va dentro del cuadro. Componente `Input Group` de shadcn.
- S6 — Se quitan `components/ai-elements`, `chatMarkdown.tsx`, `AnswerProgress.tsx` y los paquetes `ai` y `use-stick-to-bottom`.
- S7 — No cambia: «Yo» y «Asistente IA», el recuadro azul, las citas y las fuentes como en DeepSeek (S7 de `asistente-docente-internet-y-pantalla.md`), sin «Copiar» (S3 del mismo documento) y el avatar.
- S9 — Trato. El asistente trata al docente de tú y habla de sí en primera persona, en sus respuestas, sus pasos y los avisos de su ventana. Los textos que sugiere para el sílabo son impersonales. El resto de la app sigue de usted (ver L8).
- S8 (supuesto) — El detalle de cada paso se guarda desde este cambio en `contenido_mensaje.traza`, sin migración. Una respuesta anterior muestra sus pasos sin detalle.

## Tasks

- [x] T1 (S2, S8) — API: pasos con su detalle, mientras trabaja y al terminar.
- [x] T2 (S4) — instrucciones: tablas permitidas, también si Administración guardó las suyas.
- [x] T3 (S2) — web: pasos con `Trace`, en el chat y en el historial de Administración.
- [x] T4 (S4) — web: `react-markdown`.
- [x] T5 (S3, S5, S6, S7) — web: desplazamiento, mensajes, cuadro para escribir y limpieza.
- [x] T7 (S9) — instrucciones, pasos y textos de la ventana.
- [x] T6 — guía, ayuda, `temp/sistema.md`, prueba en el navegador, prueba con la IA real y revisión independiente.

## Log

- L1 (2026-12-24) — Pedido: ver S1. Los AI Elements de elements.ai-sdk.dev quedaron obsoletos a fines de noviembre de 2026; los reemplaza https://ui.shadcn.com/docs/ai-elements. De los 48 componentes de la lista sirven cuatro; las citas, las fuentes, las sugerencias y los adjuntos ya eran equivalentes, y el resto es para agentes que programan o ejecutan tareas.
- L2 (2026-12-24) — Medido antes de decidir: `react-markdown` con tablas pesa 50 KB comprimido y Streamdown, el que recomienda shadcn, 193 KB; la pantalla del sílabo pesa 681 KB. Con la configuración de sus ejemplos (`autoScroll`), el desplazamiento nuevo también dejaba al lector al final de una respuesta que llega de golpe; sin ella, la lee desde el principio.
- L3 (2026-12-24) — Visto en el navegador con una conversación simulada (copia aislada; 1440 y 390 px, claro y oscuro). (1) Al ver «Resultados de búsqueda» y volver, la conversación saltaba al inicio de la respuesta: el componente vuelve a la última pregunta cuando cambia el alto, y se ocultaba el cuadro para escribir. Ahora la lista va encima de todo. (2) Solo contaba como «el lector se movió» la rueda, el dedo o las teclas: quien arrastraba la barra y escribía varias líneas perdía su lugar. Pulsar la barra también cuenta. (3) El borde de foco del cuadro dibujaba una línea por dentro. (4) Si el docente mueve la conversación durante la espera, queda un espacio en blanco al final hasta la siguiente pregunta; es del componente y se deja.
- L4 (2026-12-24) — Peso de la pantalla del sílabo: de 681 a 669 KB comprimidos, porque el chat ya no se descarga con ella.
- L5 (2026-12-24) — Prueba con la IA real (DeepSeek Flash, copia aislada): a «Ayúdeme a repartir las horas de docencia y de práctica entre cuatro unidades» respondió por su cuenta con una tabla de cuatro columnas que suma justo 48, 32 y 64, y a «¿Qué habilidades blandas me conviene trabajar en esta asignatura?», con listas y las páginas del documento. Guardó los pasos con sus campos y documentos. 8 y 6 segundos; las dos costaron 0,24 centavos.
- L6 (2026-12-24) — En el chat local del usuario una respuesta venía envuelta en `<responder>…</responder>`: la IA escribió la llamada como texto. `answerText` quita esas etiquetas en la pantalla y en lo que la IA vuelve a leer, para que no las repita.
- L7 (2026-12-24) — Suites completas: web 2.010, API 3.367, shared 489. Prueba de navegador nueva, `assistant-chat.spec.ts`, con el asistente simulado: la respuesta larga se lee desde el principio y la conversación no se mueve al arrastrar la barra y escribir, ni al volver de las fuentes.
- L8 (2026-12-24) — Corrección del usuario, textual: «Puedes quitar de la IA en el promtp como se refiere a ud al usuario y cuando el agente hace algo sale como que hizó, no se refiere a él mismo, pero debería ser así, por ejemplo: Consulto, no consultó». Las instrucciones pedían tratar de usted; ahora piden tratar de tú, también si Administración había guardado esa parte. Los pasos dicen «Consulto», «Leo», «Reviso», «Busco» y, si algo falla, «No pude…». Para no mezclar tratos cambian también el saludo, las sugerencias y los avisos de esa ventana. Supuesto: quitar el «usted» es pasar al «tú».
- L9 (2026-12-24) — Revisión independiente: siete avisos, seis atendidos. (1) Si la ventana no se podía descargar (sin red, o tras un despliegue), desaparecía toda la pantalla del sílabo: `AssistantGuard` la cierra, avisa que recargue y el sílabo sigue. (2) Una respuesta con miles de marcas anidadas tumbaba la pantalla cada vez que se abría: se dejan cuatro niveles. (3) Desde la pregunta 51 cada envío saltaba a la más antigua: solo ancla la última. (4) Lo escrito justo debajo de una lista o tabla quedaba dentro de ella: se separa. (5) Seleccionar texto o abrir los pasos con el teclado perdía el sitio: también cuentan como leer. (6) El contador de segundos no llegaba al contraste mínimo. Sin cambiar: (7) si Administración guarda tal cual la frase antigua de «usted» o la que prohibía tablas, se cambia por la nueva; cualquier otra redacción se respeta. Web 2.014; los casos 1, 3 y 5 se probaron en el navegador, cuatro veces cada uno.
