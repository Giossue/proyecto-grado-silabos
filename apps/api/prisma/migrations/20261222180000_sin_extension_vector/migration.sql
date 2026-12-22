DO $$
BEGIN
  DROP EXTENSION IF EXISTS vector;
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'La extensión vector queda instalada: solo puede quitarla su dueño';
END
$$;
