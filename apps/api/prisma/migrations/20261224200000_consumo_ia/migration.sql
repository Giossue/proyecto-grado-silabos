BEGIN;

CREATE TABLE "consumo_ia" (
  "consumo_ia_id" uuid PRIMARY KEY,
  "uso" varchar(30) NOT NULL,
  "modelo" varchar(120),
  "veces" integer NOT NULL DEFAULT 1,
  "tokens_entrada" integer NOT NULL DEFAULT 0,
  "tokens_cache" integer NOT NULL DEFAULT 0,
  "tokens_salida" integer NOT NULL DEFAULT 0,
  "costo_usd" numeric(12, 6) NOT NULL,
  "referencia_id" uuid,
  "usuario_id" uuid,
  "carrera_id" uuid,
  "periodo_academico_id" uuid,
  "creado_en" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "consumo_ia_uso_check" CHECK (btrim("uso") <> ''),
  CONSTRAINT "consumo_ia_cantidades_check" CHECK (
    "veces" > 0 AND "tokens_entrada" >= 0 AND "tokens_salida" >= 0 AND "costo_usd" >= 0 AND "tokens_cache" BETWEEN 0 AND "tokens_entrada"
  ),
  CONSTRAINT "consumo_ia_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "usuarios" ("usuario_id") ON DELETE SET NULL,
  CONSTRAINT "consumo_ia_carrera_id_fk" FOREIGN KEY ("carrera_id") REFERENCES "carreras" ("carrera_id") ON DELETE RESTRICT,
  CONSTRAINT "consumo_ia_periodo_academico_id_fk" FOREIGN KEY ("periodo_academico_id") REFERENCES "periodos_academicos" ("periodo_academico_id") ON DELETE SET NULL
);

CREATE INDEX "consumo_ia_referencia_id_idx" ON "consumo_ia" ("referencia_id");
CREATE INDEX "consumo_ia_usuario_id_idx" ON "consumo_ia" ("usuario_id");
CREATE INDEX "consumo_ia_carrera_id_idx" ON "consumo_ia" ("carrera_id");
CREATE INDEX "consumo_ia_periodo_academico_id_idx" ON "consumo_ia" ("periodo_academico_id");

-- El costo de cada respuesta del chat sale de su JSON; las más antiguas solo guardaron sus tokens y se calcula con el precio de su modelo
-- (DeepSeek cobra el doble en sus horas pico). Lo que costó abrir los PDF venía sumado con el chat: se reparte según el precio de los tokens
-- de cada uno, que se cobraron a la misma hora y con el mismo modelo.
WITH "precios" ("modelo", "entrada", "cache", "salida", "pico") AS (
  VALUES ('deepseek-v4-pro', 0.66, 0.022, 1.98, 2), ('deepseek-flash', 0.15, 0.003, 0.6, 2), ('gemini-helium', 1.5, 0.075, 7.5, 1), ('gemini-4-neon', 3, 0.15, 15, 1)
),
"tokens" AS (
  SELECT mensaje_ia_id, parte, coalesce(sum(valor) FILTER (WHERE dato = 'veces'), 0)::integer AS veces, coalesce(sum(valor) FILTER (WHERE dato = 'prompt'), 0)::integer AS entrada,
    least(coalesce(sum(valor) FILTER (WHERE dato = 'cached'), 0), coalesce(sum(valor) FILTER (WHERE dato = 'prompt'), 0))::integer AS cache, coalesce(sum(valor) FILTER (WHERE dato = 'completion'), 0)::integer AS salida
  FROM (
    SELECT mensaje."mensaje_ia_id", parte."nombre" AS parte, dato."key" AS dato, CASE WHEN jsonb_typeof(dato."value") = 'number' THEN greatest((dato."value" #>> '{}')::numeric, 0) END AS valor
    FROM "mensajes_ia" mensaje
      CROSS JOIN (VALUES ('uso'), ('uso_documentos')) AS parte ("nombre")
      CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(mensaje."contenido_mensaje" -> parte."nombre") = 'object' THEN mensaje."contenido_mensaje" -> parte."nombre" ELSE '{}' END) AS dato
    WHERE mensaje."rol" = 'asistente'
  ) valores
  GROUP BY 1, 2
),
"respuestas" AS (
  SELECT mensaje."mensaje_ia_id", mensaje."creado_en", sesion."usuario_id", carrera."carrera_id", periodo."periodo_academico_id",
    nullif(regexp_replace(coalesce(mensaje."contenido_mensaje" ->> 'version_pasarela', ''), '^[^:]*:', ''), '') AS "modelo",
    CASE WHEN jsonb_typeof(mensaje."contenido_mensaje" -> 'costo_usd') = 'number' THEN greatest((mensaje."contenido_mensaje" ->> 'costo_usd')::numeric, 0) END AS "costo",
    CASE WHEN extract(isodow FROM mensaje."creado_en" AT TIME ZONE 'UTC') <= 5 AND extract(hour FROM mensaje."creado_en" AT TIME ZONE 'UTC') IN (1, 2, 3, 6, 7, 8, 9) THEN 1 ELSE 0 END AS "hora_pico",
    coalesce(chat.entrada, 0) AS "chat_entrada", coalesce(chat.cache, 0) AS "chat_cache", coalesce(chat.salida, 0) AS "chat_salida",
    CASE WHEN lectura.entrada + lectura.salida > 0 THEN greatest(lectura.veces, 1) ELSE 0 END AS "lecturas", coalesce(lectura.entrada, 0) AS "lectura_entrada", coalesce(lectura.cache, 0) AS "lectura_cache", coalesce(lectura.salida, 0) AS "lectura_salida"
  FROM "mensajes_ia" mensaje
    INNER JOIN "sesiones_ia" sesion ON sesion."sesion_ia_id" = mensaje."sesion_ia_id"
    LEFT JOIN "silabos" silabo ON silabo."silabo_id" = sesion."silabo_id"
    LEFT JOIN "convocatorias_carreras" convocatoria ON convocatoria."convocatoria_carrera_id" = silabo."convocatoria_carrera_id"
    LEFT JOIN "convocatorias_universidad" proceso ON proceso."convocatoria_universidad_id" = convocatoria."convocatoria_universidad_id"
    LEFT JOIN "carreras" carrera ON carrera."carrera_id" = coalesce(convocatoria."carrera_id", (sesion."silabo_anterior" ->> 'carrera_id')::uuid)
    LEFT JOIN "periodos_academicos" periodo ON periodo."periodo_academico_id" = coalesce(proceso."periodo_academico_id", (sesion."silabo_anterior" ->> 'periodo_academico_id')::uuid)
    LEFT JOIN "tokens" chat ON chat.mensaje_ia_id = mensaje."mensaje_ia_id" AND chat.parte = 'uso'
    LEFT JOIN "tokens" lectura ON lectura.mensaje_ia_id = mensaje."mensaje_ia_id" AND lectura.parte = 'uso_documentos'
  WHERE mensaje."rol" = 'asistente' AND (jsonb_typeof(mensaje."contenido_mensaje" -> 'costo_usd') = 'number' OR jsonb_typeof(mensaje."contenido_mensaje" -> 'uso') = 'object')
),
"valoradas" AS (
  SELECT respuesta.*, CASE WHEN respuesta."hora_pico" = 1 THEN coalesce(precio."pico", 1) ELSE 1 END AS "factor",
    coalesce((respuesta."chat_entrada" - respuesta."chat_cache") * precio."entrada" + respuesta."chat_cache" * precio."cache" + respuesta."chat_salida" * precio."salida", 0) AS "valor_chat",
    coalesce((respuesta."lectura_entrada" - respuesta."lectura_cache") * precio."entrada" + respuesta."lectura_cache" * precio."cache" + respuesta."lectura_salida" * precio."salida", 0) AS "valor_lectura"
  FROM "respuestas" respuesta LEFT JOIN "precios" precio ON precio."modelo" = respuesta."modelo"
),
"cobradas" AS (
  SELECT valorada.*, round(coalesce("costo", ("valor_chat" + "valor_lectura") * "factor" / 1000000), 6) AS "cobrado" FROM "valoradas" valorada
),
"repartidas" AS (
  SELECT cobrada.*, CASE WHEN "valor_lectura" > 0 THEN round("cobrado" * "valor_lectura" / ("valor_chat" + "valor_lectura"), 6) ELSE 0 END AS "costo_lectura"
  FROM "cobradas" cobrada
)
INSERT INTO "consumo_ia" ("consumo_ia_id", "uso", "modelo", "veces", "tokens_entrada", "tokens_cache", "tokens_salida", "costo_usd", "referencia_id", "usuario_id", "carrera_id", "periodo_academico_id", "creado_en")
SELECT gen_random_uuid(), 'chat', "modelo", 1, "chat_entrada", "chat_cache", "chat_salida", "cobrado" - "costo_lectura", "mensaje_ia_id", "usuario_id", "carrera_id", "periodo_academico_id", "creado_en"
FROM "repartidas"
UNION ALL
SELECT gen_random_uuid(), 'lectura', "modelo", "lecturas", "lectura_entrada", "lectura_cache", "lectura_salida", "costo_lectura", "mensaje_ia_id", "usuario_id", "carrera_id", "periodo_academico_id", "creado_en"
FROM "repartidas" WHERE "lecturas" > 0;

UPDATE "mensajes_ia" SET "contenido_mensaje" = "contenido_mensaje" - ARRAY['uso', 'uso_documentos', 'costo_usd', 'version_pasarela']
WHERE "rol" = 'asistente' AND "contenido_mensaje" ?| ARRAY['uso', 'uso_documentos', 'costo_usd', 'version_pasarela'];

COMMIT;
