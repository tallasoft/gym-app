-- El historial de estados de las empresas (suspensiones / reactivaciones) se guardaba con la hora
-- de Lima "naive", pero el panel lo interpreta como UTC y lo mostraba 5 horas antes.
-- Desde ahora se guarda la hora real (UTC); se corrigen los registros existentes.
-- Los registros 'migracion' se crearon con now() del servidor (ya en UTC) y no se tocan.
UPDATE "empresa_estado_historial" SET "fecha" = "fecha" + INTERVAL '5 hours' WHERE "usuario" <> 'migracion';
