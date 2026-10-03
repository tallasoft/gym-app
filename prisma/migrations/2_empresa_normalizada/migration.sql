-- Normaliza la tabla empresas:
--   · plan (texto)               → planes_plataforma + empresas.plan_id
--   · credenciales / remitente   → empresa_integraciones (1:1)
--   · motivo_suspension          → empresa_estado_historial (auditoría de suspensiones)
-- Los datos existentes se copian a las nuevas tablas antes de quitar las columnas.

-- ── Planes de la plataforma ──────────────────────────────────────
CREATE TABLE "planes_plataforma" (
    "id" SERIAL NOT NULL,
    "codigo" VARCHAR(30) NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "descripcion" VARCHAR(255),
    "precio_mensual" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "max_socios" INTEGER,
    "max_usuarios" INTEGER,
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "planes_plataforma_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "planes_plataforma_codigo_key" ON "planes_plataforma"("codigo");

INSERT INTO "planes_plataforma" ("codigo", "nombre", "descripcion") VALUES
    ('BASICO', 'Básico', 'Gestión completa de un gimnasio'),
    ('PRO', 'Pro', 'Incluye facturación electrónica y catálogo online'),
    ('ENTERPRISE', 'Enterprise', 'Soporte prioritario y límites a medida');

-- Planes con otros códigos que ya estuvieran en uso
INSERT INTO "planes_plataforma" ("codigo", "nombre")
SELECT DISTINCT "plan", "plan" FROM "empresas"
WHERE "plan" NOT IN (SELECT "codigo" FROM "planes_plataforma");

ALTER TABLE "empresas" ADD COLUMN "plan_id" INTEGER;
UPDATE "empresas" e SET "plan_id" = p."id" FROM "planes_plataforma" p WHERE p."codigo" = e."plan";
ALTER TABLE "empresas" ALTER COLUMN "plan_id" SET NOT NULL;
CREATE INDEX "empresas_plan_id_idx" ON "empresas"("plan_id");

-- ── Integraciones (1:1) ──────────────────────────────────────────
CREATE TABLE "empresa_integraciones" (
    "empresa_id" INTEGER NOT NULL,
    "facturacion_ruc" VARCHAR(11),
    "facturacion_api_key" VARCHAR(255),
    "consulta_api_token" TEXT,
    "mail_from_name" VARCHAR(100),
    "fecha_modificacion" TIMESTAMP(6),

    CONSTRAINT "empresa_integraciones_pkey" PRIMARY KEY ("empresa_id")
);

INSERT INTO "empresa_integraciones" ("empresa_id", "facturacion_ruc", "facturacion_api_key", "consulta_api_token", "mail_from_name")
SELECT "id", "facturacion_ruc", "facturacion_api_key", "consulta_api_token", "mail_from_name" FROM "empresas";

-- ── Historial de estado ──────────────────────────────────────────
CREATE TABLE "empresa_estado_historial" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "activo" BOOLEAN NOT NULL,
    "motivo" VARCHAR(255),
    "usuario" VARCHAR(100) NOT NULL,
    "fecha" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "empresa_estado_historial_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "empresa_estado_historial_empresa_id_fecha_idx" ON "empresa_estado_historial"("empresa_id", "fecha");

-- Las empresas suspendidas conservan su motivo como primer registro del historial
INSERT INTO "empresa_estado_historial" ("empresa_id", "activo", "motivo", "usuario")
SELECT "id", false, "motivo_suspension", 'migracion' FROM "empresas" WHERE "activo" = false;

-- ── Columnas que pasan a las nuevas tablas ───────────────────────
ALTER TABLE "empresas"
    DROP COLUMN "plan",
    DROP COLUMN "motivo_suspension",
    DROP COLUMN "facturacion_ruc",
    DROP COLUMN "facturacion_api_key",
    DROP COLUMN "consulta_api_token",
    DROP COLUMN "mail_from_name";

-- ── Claves foráneas ──────────────────────────────────────────────
ALTER TABLE "empresas" ADD CONSTRAINT "empresas_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "planes_plataforma"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "empresa_integraciones" ADD CONSTRAINT "empresa_integraciones_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "empresa_estado_historial" ADD CONSTRAINT "empresa_estado_historial_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
