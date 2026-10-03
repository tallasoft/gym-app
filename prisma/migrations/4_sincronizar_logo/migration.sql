-- El logo vive en dos lugares que ahora se mantienen sincronizados: empresas.logo_url (panel central,
-- login, tickets) y configuracion_web.logo_url (catálogo, editado por el gimnasio).
-- Toma el del catálogo, que es el que el gimnasio actualiza.
UPDATE "empresas" e
SET "logo_url" = c."logo_url"
FROM "configuracion_web" c
WHERE c."empresa_id" = e."id"
  AND c."logo_url" IS NOT NULL
  AND e."logo_url" IS DISTINCT FROM c."logo_url";
