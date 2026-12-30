# Correcciones de las pruebas en el navegador

Cerrar los puntos 7 a 15 y los detalles del informe del 2026-12-29 (`temp/resultados/pruebas-navegador-2026-12-29.md`). Rama: main. Pruebas: vitest y una comprobación final en una copia aparte.

## Specs

- S1 — Pedido (2026-12-29): «dame una lista de el restante con opciones para decidir de una vez y hagas con multiagentes». Respuestas a la lista: «C / No comprendo / A / A / A / A / A / A / No comprendo».
- S2 (1C) — Con el plazo de entrega vencido no se puede pedir una corrección: ni Coordinación ni Biblioteca (supuesto: es el mismo caso, el docente no podría editar). La pantalla y el servidor dicen por qué y qué falta: que Administración prorrogue el plazo. Aprobar y firmar siguen igual.
- S3 (3A) — Activar una cuenta: los intentos se cuentan por persona (su enlace), con un límite más alto por red.
- S4 (4A) — En el formulario del docente, una respuesta que no cumple su regla (texto, número mínimo o máximo) se marca en su campo con su mensaje, y «Siguiente» no avanza ni da la sección por completa.
- S5 (5A) — Botones de envío siempre encendidos en Crear facultad, Crear carrera, Asignar docente y «Siguiente» de Nuevo periodo: al pulsar marcan lo que falta y llevan el foco al primero. Solo se apagan mientras se envía.
- S6 (6A) — Eliminar en el Formulario una pregunta que está puesta en el Word avisa antes, y dice qué pasa: la celda saldrá vacía y habrá que quitar ese campo del Word.
- S7 (7A) — Una materia con 0 horas y 0 créditos se sigue aceptando. Sin cambio.
- S8 (8A) — La confirmación de «Finalizar» dice cuántos sílabos quedan sin aprobar.
- S9 (2A y 9) — Se rechaza el periodo académico cuyas fechas se crucen con las de otro, sin mínimo ni máximo de duración. Se borra el párrafo «pág. 9» de la plantilla (texto inicial de «Conducta y comportamiento ético») y del proceso abierto; los envíos ya hechos no se tocan.
- S10 — Se arregla sin preguntar: los puntos 9, 10, 11, 12 y 14 y la lista «Detalles» del informe.

## Tasks

Cada tarea la hace un agente, solo en sus archivos. La ayuda, las guías, `temp/sistema.md` y los commits los hace el padre.

- [x] T1 (S3, S10) — Cuentas e importaciones: activación; importar usuarios con carrera inexistente, repetida o con coordinador (en la revisión y con su fila); «Too Many Attempts»; punto que falta en `CoordinatorReplacementConfirm`; «p. m..» en Entidades de firma; «Recuperar contraseña» en 360 y 390 px.
- [x] T2 (S5, S8, S10) — Académico y procesos: botones; «Finalizar»; calendario de prórroga; «Archívela»; «horas pae» y «horas totales»; pendientes de Coordinación con el proceso cerrado; franja del plazo en celular.
- [x] T3 (S2, S4, S10) — Docente y revisión: plazo vencido; firma con el proceso cerrado (Biblioteca y docente); caracteres que no se pueden guardar, en la entrada común de la API; «Mis sílabos?page=2»; mensaje de horas fuera de la vista al enviar; «nota general»; hora del ZIP.
- [x] T4 (S6, S10) — Plantilla y documentos: aviso al eliminar; título «Formulario» sobre el editor de Word; «Proceso activo» al guardar; párrafo de más de 20 000 letras; PDF de apoyo dañado; letra del visor de PDF; título y autor del PDF final.
- [x] T5 — Padre: integración, comprobación en el navegador, documentación y commits.

## Log

- L1 (2026-12-29) — Pedido y respuestas en S1. Se reparte en cuatro agentes con archivos separados porque lo pidió el usuario.
- L2 (2026-12-29) — Aclaración del usuario: «2. A, menos el minimo y el máximo, eso podría variar / 9. o sea está en el pdf? entonces si bórralo porfa igual revisa si está en produccion». Borrado en la base local, conservando la fecha de la plantilla. Producción: a la espera de que autorice el acceso.
- L3 (2026-12-29) — Al integrar T2, el padre añadió: la cola de Coordinación no lista los sílabos de un proceso finalizado, «Agregar paralelos» queda siempre encendido y el calendario se abre en el primer mes permitido.
- L4 (2026-12-29) — Integrado y verificado: 6 458 pruebas en verde y, en una copia aparte, respuesta fuera de regla, plazo vencido (pantalla y servidor), periodos cruzados, «Finalizar», prórroga, eliminar una pregunta del Word, PDF dañado, activación, importación, celular a 360 y 390 px y título del PDF. Sin ver en el navegador: Biblioteca con el plazo vencido y las firmas con el proceso cerrado (solo pruebas automáticas) y el aviso flotante sobre el editor de Word.
- L5 (2026-12-29) — A pedido del usuario («lo que no viste miralo, para eso tienes playwright»), visto en el navegador, en una copia: Biblioteca con el plazo vencido (también en celular), Biblioteca y docente firmando mientras Administración finaliza, el aviso flotante del editor de Word y su «Guardar», y el ciclo completo hasta el PDF final, con título, autor y sin «pág. 9».
- L6 (2026-12-29) — El usuario autorizó el acceso a producción («ok hazlo»). «pág. 9» borrado de la plantilla de producción, con respaldo previo y conservando la fecha de la plantilla. Allí el proceso está finalizado: su formulario y el único envío que lo tienen no se tocaron.
