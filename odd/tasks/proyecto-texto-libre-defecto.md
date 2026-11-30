# Texto libre por defecto en el proyecto de carrera

Coordinación encuentra los campos vacíos de cada materia definidos por defecto para que los llene el docente. Se preservan los contenidos y elecciones ya guardados, el texto de la plantilla y sus tablas protegidas.

## Specs

- S1 — El usuario solicita el 2026-11-30 que todos los campos estén en «Texto libre» por defecto y que el avance ya no salga 0/10 para una materia nueva.
- S2 — El comportamiento debe coincidir entre avance, editor, apertura del proceso y sílabo; no sobrescribe lo definido por Coordinación ni altera las revisiones congeladas.
- S3 — En tablas protegidas se conserva la estructura y se habilitan los espacios del docente sin reemplazarla.

## Tasks

- [x] T1 (S1–S3) — Valores por defecto coherentes en API y pantalla; guardado, avance y sílabo verificados.

## Log

- L1 (2026-11-30) — «que por defecto acá salga como texto libre»; después de crear una materia el usuario precisa: «pero sale igual 0/10 ... no te dije que por defecte todos estén en texto libre?».
- L2 (2026-11-30) — El usuario confirma que se refiere a «Texto libre» del engranaje del editor. Los diez campos de la plantilla oficial quedan definidos al leer una materia sin valores; las tablas vacías mantienen su estructura. No se sustituyen los campos con texto o variables en la plantilla: hacerlo hace desaparecer ese contenido de sílabos existentes. Pruebas de API: 2776, sin fallos; tsc sin errores. Sin prueba en navegador: la conexión de herramientas al perfil de Coordinación ya estaba ocupada.
