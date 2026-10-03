-- Multiempresa: cada gimnasio es una empresa y todas las tablas de negocio llevan empresa_id.
-- Los datos existentes se asignan a la empresa 1 (The Jungle).

CREATE TABLE "empresas" (
    "id" SERIAL NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    "razon_social" VARCHAR(200),
    "ruc" VARCHAR(11),
    "direccion" VARCHAR(255),
    "telefono" VARCHAR(15),
    "email" VARCHAR(150),
    "logo_url" VARCHAR(500),
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "motivo_suspension" VARCHAR(255),
    "plan" VARCHAR(30) NOT NULL DEFAULT 'BASICO',
    "facturacion_ruc" VARCHAR(11),
    "facturacion_api_key" VARCHAR(255),
    "consulta_api_token" TEXT,
    "mail_from_name" VARCHAR(100),
    "fecha_creacion" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fecha_modificacion" TIMESTAMP(6),

    CONSTRAINT "empresas_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "empresas_slug_key" ON "empresas"("slug");

INSERT INTO "empresas" ("id", "slug", "nombre", "logo_url")
VALUES (1, 'the-jungle', 'The Jungle', (SELECT "logo_url" FROM "configuracion_web" ORDER BY "id" LIMIT 1));
SELECT setval(pg_get_serial_sequence('"empresas"', 'id'), (SELECT MAX("id") FROM "empresas"));

-- Índices únicos globales que pasan a ser por empresa
DROP INDEX "categorias_producto_nombre_key";
DROP INDEX "cierres_caja_fecha_key";
DROP INDEX "membresias_nombre_key";
DROP INDEX "roles_nombre_key";
DROP INDEX "socios_dni_key";
DROP INDEX "socios_ruc_key";
DROP INDEX "usuarios_username_key";
DROP INDEX "ventas_serie_correlativo_idx";

-- Columna empresa_id: se rellena con 1 para los datos existentes y luego se quita el valor por defecto
ALTER TABLE "asistencias" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "categorias_producto" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "cierres_caja" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "configuracion_web" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "congelamientos" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "egresos" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "log_anulaciones" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "membresias" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "movimientos_caja" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "movimientos_inventario" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "pagos" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "productos" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "roles" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "sesiones_caja" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "slider_web" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "socios" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "solicitudes_membresia" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "solicitudes_producto" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "suscripciones" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "usuarios" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "ventas" ADD COLUMN     "empresa_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "asistencias" ALTER COLUMN "empresa_id" DROP DEFAULT;
ALTER TABLE "categorias_producto" ALTER COLUMN "empresa_id" DROP DEFAULT;
ALTER TABLE "cierres_caja" ALTER COLUMN "empresa_id" DROP DEFAULT;
ALTER TABLE "configuracion_web" ALTER COLUMN "empresa_id" DROP DEFAULT;
ALTER TABLE "congelamientos" ALTER COLUMN "empresa_id" DROP DEFAULT;
ALTER TABLE "egresos" ALTER COLUMN "empresa_id" DROP DEFAULT;
ALTER TABLE "log_anulaciones" ALTER COLUMN "empresa_id" DROP DEFAULT;
ALTER TABLE "membresias" ALTER COLUMN "empresa_id" DROP DEFAULT;
ALTER TABLE "movimientos_caja" ALTER COLUMN "empresa_id" DROP DEFAULT;
ALTER TABLE "movimientos_inventario" ALTER COLUMN "empresa_id" DROP DEFAULT;
ALTER TABLE "pagos" ALTER COLUMN "empresa_id" DROP DEFAULT;
ALTER TABLE "productos" ALTER COLUMN "empresa_id" DROP DEFAULT;
ALTER TABLE "roles" ALTER COLUMN "empresa_id" DROP DEFAULT;
ALTER TABLE "sesiones_caja" ALTER COLUMN "empresa_id" DROP DEFAULT;
ALTER TABLE "slider_web" ALTER COLUMN "empresa_id" DROP DEFAULT;
ALTER TABLE "socios" ALTER COLUMN "empresa_id" DROP DEFAULT;
ALTER TABLE "solicitudes_membresia" ALTER COLUMN "empresa_id" DROP DEFAULT;
ALTER TABLE "solicitudes_producto" ALTER COLUMN "empresa_id" DROP DEFAULT;
ALTER TABLE "suscripciones" ALTER COLUMN "empresa_id" DROP DEFAULT;
ALTER TABLE "usuarios" ALTER COLUMN "empresa_id" DROP DEFAULT;
ALTER TABLE "ventas" ALTER COLUMN "empresa_id" DROP DEFAULT;

CREATE INDEX "asistencias_empresa_id_idx" ON "asistencias"("empresa_id");
CREATE INDEX "categorias_producto_empresa_id_idx" ON "categorias_producto"("empresa_id");
CREATE UNIQUE INDEX "categorias_producto_empresa_id_nombre_key" ON "categorias_producto"("empresa_id", "nombre");
CREATE INDEX "cierres_caja_empresa_id_idx" ON "cierres_caja"("empresa_id");
CREATE UNIQUE INDEX "cierres_caja_empresa_id_fecha_key" ON "cierres_caja"("empresa_id", "fecha");
CREATE UNIQUE INDEX "configuracion_web_empresa_id_key" ON "configuracion_web"("empresa_id");
CREATE INDEX "congelamientos_empresa_id_idx" ON "congelamientos"("empresa_id");
CREATE INDEX "egresos_empresa_id_idx" ON "egresos"("empresa_id");
CREATE INDEX "log_anulaciones_empresa_id_idx" ON "log_anulaciones"("empresa_id");
CREATE INDEX "membresias_empresa_id_idx" ON "membresias"("empresa_id");
CREATE UNIQUE INDEX "membresias_empresa_id_nombre_key" ON "membresias"("empresa_id", "nombre");
CREATE INDEX "movimientos_caja_empresa_id_idx" ON "movimientos_caja"("empresa_id");
CREATE INDEX "movimientos_inventario_empresa_id_idx" ON "movimientos_inventario"("empresa_id");
CREATE INDEX "pagos_empresa_id_idx" ON "pagos"("empresa_id");
CREATE INDEX "productos_empresa_id_idx" ON "productos"("empresa_id");
CREATE INDEX "roles_empresa_id_idx" ON "roles"("empresa_id");
CREATE UNIQUE INDEX "roles_empresa_id_nombre_key" ON "roles"("empresa_id", "nombre");
CREATE INDEX "sesiones_caja_empresa_id_idx" ON "sesiones_caja"("empresa_id");
CREATE INDEX "slider_web_empresa_id_idx" ON "slider_web"("empresa_id");
CREATE INDEX "socios_empresa_id_idx" ON "socios"("empresa_id");
CREATE UNIQUE INDEX "socios_empresa_id_dni_key" ON "socios"("empresa_id", "dni");
CREATE UNIQUE INDEX "socios_empresa_id_ruc_key" ON "socios"("empresa_id", "ruc");
CREATE INDEX "solicitudes_membresia_empresa_id_idx" ON "solicitudes_membresia"("empresa_id");
CREATE INDEX "solicitudes_producto_empresa_id_idx" ON "solicitudes_producto"("empresa_id");
CREATE INDEX "suscripciones_empresa_id_idx" ON "suscripciones"("empresa_id");
CREATE INDEX "usuarios_empresa_id_idx" ON "usuarios"("empresa_id");
CREATE UNIQUE INDEX "usuarios_empresa_id_username_key" ON "usuarios"("empresa_id", "username");
CREATE INDEX "ventas_empresa_id_serie_correlativo_idx" ON "ventas"("empresa_id", "serie", "correlativo");
CREATE INDEX "ventas_empresa_id_idx" ON "ventas"("empresa_id");
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "roles" ADD CONSTRAINT "roles_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "socios" ADD CONSTRAINT "socios_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "membresias" ADD CONSTRAINT "membresias_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "suscripciones" ADD CONSTRAINT "suscripciones_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "congelamientos" ADD CONSTRAINT "congelamientos_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "asistencias" ADD CONSTRAINT "asistencias_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "categorias_producto" ADD CONSTRAINT "categorias_producto_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "productos" ADD CONSTRAINT "productos_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "movimientos_inventario" ADD CONSTRAINT "movimientos_inventario_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ventas" ADD CONSTRAINT "ventas_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sesiones_caja" ADD CONSTRAINT "sesiones_caja_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "movimientos_caja" ADD CONSTRAINT "movimientos_caja_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "log_anulaciones" ADD CONSTRAINT "log_anulaciones_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "solicitudes_membresia" ADD CONSTRAINT "solicitudes_membresia_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "solicitudes_producto" ADD CONSTRAINT "solicitudes_producto_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "configuracion_web" ADD CONSTRAINT "configuracion_web_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cierres_caja" ADD CONSTRAINT "cierres_caja_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "egresos" ADD CONSTRAINT "egresos_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "slider_web" ADD CONSTRAINT "slider_web_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
