-- Una persona puede tener a la vez cualquier combinación de roles, también Administrador con los demás.
-- Sigue vigente que cada carrera tiene una sola coordinación activa (comprobar_coordinacion_activa_unica).
BEGIN;

DROP TRIGGER "asignaciones_rol_administrador_exclusivo" ON "asignaciones_rol";
DROP FUNCTION "comprobar_administrador_exclusivo"();

COMMIT;
