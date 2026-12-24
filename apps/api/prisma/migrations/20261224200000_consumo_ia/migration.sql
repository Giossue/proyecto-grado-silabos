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

-- El costo de cada respuesta del chat sale de su JSON. Lo que costó abrir los PDF venía sumado con el chat:
-- se reparte según el precio de los tokens de cada uno, que se cobraron a la misma hora y con el mismo modelo.
WITH "precios" ("modelo", "entrada", "cache", "salida") AS (
  VALUES ('deepseek-v4-pro', 0.66, 0.022, 1.98), ('deepseek-flash', 0.15, 0.003, 0.6), ('gemini-helium', 1.5, 0.075, 7.5), ('gemini-4-neon', 3, 0.15, 15)
),
"respuestas" AS (
  SELECT mensaje."mensaje_ia_id", mensaje."creado_en", sesion."usuario_id", carrera."carrera_id", periodo."periodo_academico_id",
    nullif(regexp_replace(coalesce(mensaje."contenido_mensaje" ->> 'version_pasarela', ''), '^[^:]*:', ''), '') AS "modelo",
    (mensaje."contenido_mensaje" ->> 'costo_usd')::numeric AS "costo",
    coalesce((mensaje."contenido_mensaje" #>> '{uso,prompt}')::integer, 0) AS "chat_entrada",
    coalesce((mensaje."contenido_mensaje" #>> '{uso,cached}')::integer, 0) AS "chat_cache",
    coalesce((mensaje."contenido_mensaje" #>> '{uso,completion}')::integer, 0) AS "chat_salida",
    coalesce((mensaje."contenido_mensaje" #>> '{uso_documentos,veces}')::integer, 0) AS "lecturas",
    coalesce((mensaje."contenido_mensaje" #>> '{uso_documentos,prompt}')::integer, 0) AS "lectura_entrada",
    coalesce((mensaje."contenido_mensaje" #>> '{uso_documentos,cached}')::integer, 0) AS "lectura_cache",
    coalesce((mensaje."contenido_mensaje" #>> '{uso_documentos,completion}')::integer, 0) AS "lectura_salida"
  FROM "mensajes_ia" mensaje
    INNER JOIN "sesiones_ia" sesion ON sesion."sesion_ia_id" = mensaje."sesion_ia_id"
    LEFT JOIN "silabos" silabo ON silabo."silabo_id" = sesion."silabo_id"
    LEFT JOIN "convocatorias_carreras" convocatoria ON convocatoria."convocatoria_carrera_id" = silabo."convocatoria_carrera_id"
    LEFT JOIN "convocatorias_universidad" proceso ON proceso."convocatoria_universidad_id" = convocatoria."convocatoria_universidad_id"
    LEFT JOIN "carreras" carrera ON carrera."carrera_id" = coalesce(convocatoria."carrera_id", (sesion."silabo_anterior" ->> 'carrera_id')::uuid)
    LEFT JOIN "periodos_academicos" periodo ON periodo."periodo_academico_id" = coalesce(proceso."periodo_academico_id", (sesion."silabo_anterior" ->> 'periodo_academico_id')::uuid)
  WHERE mensaje."rol" = 'asistente' AND jsonb_typeof(mensaje."contenido_mensaje" -> 'costo_usd') = 'number'
),
"valoradas" AS (
  SELECT respuesta.*,
    coalesce((respuesta."chat_entrada" - respuesta."chat_cache") * precio."entrada" + respuesta."chat_cache" * precio."cache" + respuesta."chat_salida" * precio."salida", 0) AS "valor_chat",
    coalesce((respuesta."lectura_entrada" - respuesta."lectura_cache") * precio."entrada" + respuesta."lectura_cache" * precio."cache" + respuesta."lectura_salida" * precio."salida", 0) AS "valor_lectura"
  FROM "respuestas" respuesta LEFT JOIN "precios" precio ON precio."modelo" = respuesta."modelo"
),
"repartidas" AS (
  SELECT valorada.*, CASE WHEN "valor_lectura" > 0 THEN round("costo" * "valor_lectura" / ("valor_chat" + "valor_lectura"), 6) ELSE 0 END AS "costo_lectura"
  FROM "valoradas" valorada
)
INSERT INTO "consumo_ia" ("consumo_ia_id", "uso", "modelo", "veces", "tokens_entrada", "tokens_cache", "tokens_salida", "costo_usd", "referencia_id", "usuario_id", "carrera_id", "periodo_academico_id", "creado_en")
SELECT gen_random_uuid(), 'chat', "modelo", 1, "chat_entrada", least("chat_cache", "chat_entrada"), "chat_salida", round("costo", 6) - "costo_lectura", "mensaje_ia_id", "usuario_id", "carrera_id", "periodo_academico_id", "creado_en"
FROM "repartidas"
UNION ALL
SELECT gen_random_uuid(), 'lectura', "modelo", "lecturas", "lectura_entrada", least("lectura_cache", "lectura_entrada"), "lectura_salida", "costo_lectura", "mensaje_ia_id", "usuario_id", "carrera_id", "periodo_academico_id", "creado_en"
FROM "repartidas" WHERE "lecturas" > 0;

UPDATE "mensajes_ia" SET "contenido_mensaje" = "contenido_mensaje" - ARRAY['uso', 'uso_documentos', 'costo_usd', 'version_pasarela']
WHERE "rol" = 'asistente' AND "contenido_mensaje" ?| ARRAY['uso', 'uso_documentos', 'costo_usd', 'version_pasarela'];

COMMIT;
