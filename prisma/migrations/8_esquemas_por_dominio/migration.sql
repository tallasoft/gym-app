-- Ordena la BD por dominio: cada tabla y enum pasa de public a su esquema.
-- ALTER ... SET SCHEMA solo mueve el objeto: conserva datos, índices, llaves, secuencias y permisos.
-- public queda solo con _prisma_migrations.

CREATE SCHEMA IF NOT EXISTS "plataforma";
CREATE SCHEMA IF NOT EXISTS "cobranza";
CREATE SCHEMA IF NOT EXISTS "seguridad";
CREATE SCHEMA IF NOT EXISTS "membresias";
CREATE SCHEMA IF NOT EXISTS "inventario";
CREATE SCHEMA IF NOT EXISTS "ventas";
CREATE SCHEMA IF NOT EXISTS "caja";
CREATE SCHEMA IF NOT EXISTS "web";

-- ── plataforma ──
ALTER TABLE "public"."empresas" SET SCHEMA "plataforma";
ALTER TABLE "public"."planes_plataforma" SET SCHEMA "plataforma";
ALTER TABLE "public"."modulos_plataforma" SET SCHEMA "plataforma";
ALTER TABLE "public"."plan_modulos" SET SCHEMA "plataforma";
ALTER TABLE "public"."empresa_modulos" SET SCHEMA "plataforma";
ALTER TABLE "public"."plan_caracteristicas" SET SCHEMA "plataforma";
-- En Neon esta tabla es de "dev" (no del dueño): se mueve aparte con ese rol, por eso IF EXISTS
ALTER TABLE IF EXISTS "public"."empresa_apariencia" SET SCHEMA "plataforma";
ALTER TABLE "public"."empresa_integraciones" SET SCHEMA "plataforma";
ALTER TABLE "public"."empresa_estado_historial" SET SCHEMA "plataforma";

-- ── cobranza ──
ALTER TABLE "public"."empresa_suscripciones" SET SCHEMA "cobranza";
ALTER TABLE "public"."cobros_plataforma" SET SCHEMA "cobranza";
ALTER TABLE "public"."pagos_plataforma" SET SCHEMA "cobranza";
ALTER TABLE "public"."cobro_eventos" SET SCHEMA "cobranza";
ALTER TABLE "public"."cotizaciones" SET SCHEMA "cobranza";
ALTER TABLE "public"."cotizacion_items" SET SCHEMA "cobranza";
ALTER TYPE "public"."ConceptoCobro" SET SCHEMA "cobranza";
ALTER TYPE "public"."EstadoCobro" SET SCHEMA "cobranza";
ALTER TYPE "public"."MetodoPagoPlataforma" SET SCHEMA "cobranza";
ALTER TYPE "public"."EstadoCotizacion" SET SCHEMA "cobranza";
ALTER TYPE "public"."TipoItemCotizacion" SET SCHEMA "cobranza";

-- ── seguridad ──
ALTER TABLE "public"."usuarios" SET SCHEMA "seguridad";
ALTER TABLE "public"."roles" SET SCHEMA "seguridad";
ALTER TABLE "public"."permisos" SET SCHEMA "seguridad";
ALTER TABLE "public"."rol_permiso" SET SCHEMA "seguridad";

-- ── membresias ──
ALTER TABLE "public"."socios" SET SCHEMA "membresias";
ALTER TABLE "public"."membresias" SET SCHEMA "membresias";
ALTER TABLE "public"."suscripciones" SET SCHEMA "membresias";
ALTER TABLE "public"."congelamientos" SET SCHEMA "membresias";
ALTER TABLE "public"."pagos" SET SCHEMA "membresias";
ALTER TABLE "public"."asistencias" SET SCHEMA "membresias";
ALTER TYPE "public"."EstadoSocio" SET SCHEMA "membresias";
ALTER TYPE "public"."EstadoMembresia" SET SCHEMA "membresias";
ALTER TYPE "public"."EstadoPago" SET SCHEMA "membresias";

-- ── inventario ──
ALTER TABLE "public"."categorias_producto" SET SCHEMA "inventario";
ALTER TABLE "public"."productos" SET SCHEMA "inventario";
ALTER TABLE "public"."movimientos_inventario" SET SCHEMA "inventario";
ALTER TYPE "public"."TipoMovimientoInventario" SET SCHEMA "inventario";

-- ── ventas ──
ALTER TABLE "public"."ventas" SET SCHEMA "ventas";
ALTER TABLE "public"."detalle_ventas" SET SCHEMA "ventas";
ALTER TABLE "public"."pagos_venta" SET SCHEMA "ventas";
ALTER TYPE "public"."TipoComprobante" SET SCHEMA "ventas";

-- ── caja ──
ALTER TABLE "public"."sesiones_caja" SET SCHEMA "caja";
ALTER TABLE "public"."movimientos_caja" SET SCHEMA "caja";
ALTER TABLE "public"."log_anulaciones" SET SCHEMA "caja";
ALTER TABLE "public"."cierres_caja" SET SCHEMA "caja";
ALTER TABLE "public"."egresos" SET SCHEMA "caja";
ALTER TYPE "public"."EstadoSesion" SET SCHEMA "caja";
ALTER TYPE "public"."TipoMovimientoCaja" SET SCHEMA "caja";
ALTER TYPE "public"."MetodoPago" SET SCHEMA "caja";

-- ── web ──
ALTER TABLE "public"."configuracion_web" SET SCHEMA "web";
ALTER TABLE "public"."slider_web" SET SCHEMA "web";
ALTER TABLE "public"."solicitudes_membresia" SET SCHEMA "web";
ALTER TABLE "public"."solicitudes_producto" SET SCHEMA "web";
ALTER TABLE "public"."detalle_solicitud_producto" SET SCHEMA "web";
ALTER TYPE "public"."EstadoSolicitud" SET SCHEMA "web";

-- ── Permisos ──
-- En Neon la app se conecta con el rol "dev" (sin ser dueño): necesita USAGE en cada esquema y los
-- permisos por defecto para las tablas/secuencias que creen las próximas migraciones.
-- En local (sin rol "dev") no hace nada.
DO $$
DECLARE e text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dev') THEN
    FOREACH e IN ARRAY ARRAY['plataforma', 'cobranza', 'seguridad', 'membresias', 'inventario', 'ventas', 'caja', 'web'] LOOP
      EXECUTE format('GRANT USAGE ON SCHEMA %I TO dev', e);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA %I TO dev', e);
      EXECUTE format('GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA %I TO dev', e);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO dev', e);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO dev', e);
    END LOOP;
  END IF;
END $$;
