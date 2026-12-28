-- Rol "socio": ve todo el panel pero no cancela, borra ni cambia permisos.
-- Se guarda como rol 'vendedor' + socio = 1 porque el CHECK de "rol" no admite valores nuevos.
ALTER TABLE usuarios ADD COLUMN socio INTEGER NOT NULL DEFAULT 0;
