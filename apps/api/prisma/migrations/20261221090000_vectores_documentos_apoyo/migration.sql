-- Búsqueda por significado en los documentos de apoyo: cada trozo guarda su sección (ruta de títulos) y su vector (Snowflake/snowflake-arctic-embed-l-v2.0, 1.024 números). Sin índice aproximado: son pocos trozos por carrera y la búsqueda exacta no se salta ninguno.
-- pgvector no es una extensión «trusted»: si no está instalada, la crea antes un superusuario con esta misma línea.
CREATE EXTENSION IF NOT EXISTS vector;

ALTER TABLE public.fragmentos_documento_apoyo
    ADD COLUMN seccion_fragmento text NOT NULL DEFAULT '',
    ADD COLUMN vector_fragmento vector(1024);
