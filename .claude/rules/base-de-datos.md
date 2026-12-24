---
paths:
  - "apps/api/prisma/**"
  - "apps/api/src/server/**"
---

# Diseño de la base de datos

- No crees una tabla para un solo dato: usa una columna donde corresponde. Datos de 1 a 1 con una fila existente van como columnas de esa fila (el índice de un documento de apoyo vive en dos columnas de `documentos_apoyo`, no en una tabla aparte).
- No crees tablas para lo que es solo texto de un mensaje.
- La IA usa el diseño estándar, como en n8n: `sesiones_ia` y `mensajes_ia`, nada más. Lo que se paga va aparte, en `consumo_ia`: una fila por cada consumo (chat, PDF, internet, documento o lo que se agregue), que queda aunque se borre el documento; el costo no se guarda en ningún JSON (pedido por el usuario, 2026-12-24).
- Antes de añadir una tabla, explica en palabras simples para qué es y por qué no basta una columna o el contenido del mensaje. Cambiar el diseño actual necesita el visto bueno del usuario y una migración nueva.
- Al quitar una función, quita también sus tablas.

**Por qué:** el usuario se molestó al ver tablas que eran en la práctica un interruptor por campo o que ya no hacían falta tras simplificar una función.
