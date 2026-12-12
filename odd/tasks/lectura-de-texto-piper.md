Objetivo: que «Lectura de texto» suene en cualquier equipo, con una voz de Piper que corre en el servidor de la universidad.
Rama: main (el usuario hace sus commits en main). Entrega: un solo bloque de commits. Pruebas: Vitest (api y web).

## Specs

- S1 — «NO podemos usar algo que ya existe? o sea que no dependa del equipo del usuario?». El usuario eligió «En nuestro servidor (Recomendado)»: Piper corre como un servicio más, como Gotenberg. La web manda la frase a nuestro servidor y recibe el audio. El texto no sale de la universidad: no se usan voces de Google ni del equipo.
- S2 — «probé lo de lector de texto pero no escucho nada». Si el servicio de voz no responde, la persona lo sabe con un aviso; nunca queda en silencio sin explicación. (Supuesto: el texto del aviso lo propone el agente.)
- S3 — Se conserva lo que ya no se lee: contraseñas y campos marcados como secretos.
- S4 — Producción: el servicio queda en `compose.yaml` y `compose.dokploy.yaml`. Desplegarlo en el servidor pide confirmación del usuario.

## Tasks

- T1 — S1, S4 — imagen `infra/piper` (Piper 1.9.1 con su servidor HTTP y la voz `es_MX-claude-high`), servicio local `silabos-piper` (127.0.0.1:3030) y compose — inline — hecho
- T2 — S1, S3 — API `POST accessibility/speech`: valida el texto, limita peticiones, pide el audio a Piper y lo devuelve — inline — hecho (RED: módulo inexistente; GREEN: `speech.test.ts` 5/5)
- T3 — S1, S2, S3 — web: `lib/speech.ts` reproduce el audio del servidor; aviso si falla — inline — hecho (RED: 8 fallos en `speech.privacy.test.ts`; GREEN 8/8)
- T4 — S1–S4 — documentación (`docs/sistema.md`, `README.md`, `.env.example`) y verificación en el navegador — inline — hecho

## Log

- L1 (2026-12-12) — «ok, ahora si viste que funcione todas las opcionesde accesibilidad, porque por ejemplo probé lo de lector de texto pero no escucho nada». Revisado en un navegador aparte: tamaño, colores, fuente legible, texto espaciado, reducir efectos, restablecer y atajos funcionan. La lectura calla porque solo usa voces instaladas en el equipo (para no mandar el texto a Google) y este Linux no tiene ninguna; Chrome solo trae voces «Google», por internet.
- L2 (2026-12-12) — Respuesta del usuario: «NO podemos usar algo que ya existe? o sea que no dependa del equipo del usuario?». Se propuso Piper; eligió «En nuestro servidor (Recomendado)».
- L3 (2026-12-12) — Muestras de cinco voces; el usuario eligió «México, hombre (claude)» (`es_MX-claude-high`). Piper responde en 60–180 ms por frase.
- L4 (2026-12-12) — Verificación: API 2926 y web 1689 pruebas verdes. Con sesión real, `POST /api/v1/accessibility/speech` devolvió 200, `audio/wav`, 145 KB, en 225 ms. En Chrome sin interfaz, al activar la lectura y pasar el cursor, se mandaron «Lectura de texto activada», «Abrir preferencias de accesibilidad contraído» y «Docentes», y se reprodujo su audio. El `/download` de Piper falla dentro del contenedor (voces de solo lectura, usuario `nobody`). Pendiente: desplegar `silabos-piper` en producción, con confirmación del usuario. Riesgo: ítem 5 (servicio nuevo en el despliegue).
- L5 (2026-12-12) — «mejor no, quitalo nomás esa opción». Se deshizo Piper (revertido cda7777: sin `infra/piper`, servicio en compose, endpoint ni `PIPER_URL`) y se quitó «Lectura de texto» del panel de accesibilidad: la opción, Alt + L, `settings.speech` (una preferencia guardada con `speech` se olvida), `lib/speech.ts`, el anuncio en vivo y el contorno `[data-a11y-speaking]`. La guía de accesibilidad ya no la nombra. S1–S4 quedan sin efecto. Se borraron el servicio local `silabos-piper`, su contenedor y su imagen. Riesgo: ninguno.
