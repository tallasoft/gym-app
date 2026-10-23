-- Cobranza de la plataforma: condiciones de cobro por empresa, cobros, pagos, trazabilidad
-- (cobro_eventos) y cotizaciones. Solo agrega tablas y tipos nuevos.

-- CreateEnum
CREATE TYPE "ConceptoCobro" AS ENUM ('MENSUALIDAD', 'IMPLEMENTACION', 'SERVICIO', 'OTRO');

-- CreateEnum
CREATE TYPE "EstadoCobro" AS ENUM ('PENDIENTE', 'PAGADO', 'ANULADO');

-- CreateEnum
CREATE TYPE "MetodoPagoPlataforma" AS ENUM ('TRANSFERENCIA', 'YAPE', 'PLIN', 'EFECTIVO', 'TARJETA', 'OTRO');

-- CreateEnum
CREATE TYPE "EstadoCotizacion" AS ENUM ('BORRADOR', 'ENVIADA', 'ACEPTADA', 'RECHAZADA');

-- CreateEnum
CREATE TYPE "TipoItemCotizacion" AS ENUM ('MENSUAL', 'UNICO');

-- CreateTable
CREATE TABLE "empresa_suscripciones" (
    "empresa_id" INTEGER NOT NULL,
    "precio_mensual" DECIMAL(10,2) NOT NULL,
    "aplica_igv" BOOLEAN NOT NULL DEFAULT true,
    "dia_cobro" INTEGER NOT NULL DEFAULT 1,
    "dias_credito" INTEGER NOT NULL DEFAULT 5,
    "fecha_inicio" DATE NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "notas" VARCHAR(255),
    "fecha_modificacion" TIMESTAMP(6),

    CONSTRAINT "empresa_suscripciones_pkey" PRIMARY KEY ("empresa_id")
);

-- CreateTable
CREATE TABLE "cobros_plataforma" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "concepto" "ConceptoCobro" NOT NULL,
    "periodo" DATE,
    "descripcion" VARCHAR(255) NOT NULL,
    "subtotal" DECIMAL(10,2) NOT NULL,
    "igv" DECIMAL(10,2) NOT NULL,
    "total" DECIMAL(10,2) NOT NULL,
    "fecha_emision" DATE NOT NULL,
    "fecha_vencimiento" DATE NOT NULL,
    "estado" "EstadoCobro" NOT NULL DEFAULT 'PENDIENTE',
    "cotizacion_id" INTEGER,
    "creado_por" VARCHAR(100) NOT NULL,
    "fecha_creacion" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cobros_plataforma_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pagos_plataforma" (
    "id" SERIAL NOT NULL,
    "cobro_id" INTEGER NOT NULL,
    "fecha" DATE NOT NULL,
    "monto" DECIMAL(10,2) NOT NULL,
    "metodo" "MetodoPagoPlataforma" NOT NULL,
    "referencia" VARCHAR(100),
    "notas" VARCHAR(255),
    "anulado" BOOLEAN NOT NULL DEFAULT false,
    "registrado_por" VARCHAR(100) NOT NULL,
    "fecha_registro" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pagos_plataforma_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cobro_eventos" (
    "id" SERIAL NOT NULL,
    "cobro_id" INTEGER NOT NULL,
    "tipo" VARCHAR(30) NOT NULL,
    "detalle" VARCHAR(255) NOT NULL,
    "usuario" VARCHAR(100) NOT NULL,
    "fecha" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cobro_eventos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cotizaciones" (
    "id" SERIAL NOT NULL,
    "numero" VARCHAR(20) NOT NULL,
    "fecha" DATE NOT NULL,
    "validez_dias" INTEGER NOT NULL DEFAULT 15,
    "empresa_id" INTEGER,
    "cliente_nombre" VARCHAR(150) NOT NULL,
    "cliente_documento" VARCHAR(11),
    "contacto" VARCHAR(150),
    "telefono" VARCHAR(30),
    "email" VARCHAR(150),
    "plan_id" INTEGER,
    "aplica_igv" BOOLEAN NOT NULL DEFAULT true,
    "primera_mensualidad_al_inicio" BOOLEAN NOT NULL DEFAULT true,
    "descuento_mensual_pct" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "descuento_unico_pct" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "estado" "EstadoCotizacion" NOT NULL DEFAULT 'BORRADOR',
    "notas" VARCHAR(1000),
    "creado_por" VARCHAR(100) NOT NULL,
    "fecha_creacion" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fecha_modificacion" TIMESTAMP(6),

    CONSTRAINT "cotizaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cotizacion_items" (
    "id" SERIAL NOT NULL,
    "cotizacion_id" INTEGER NOT NULL,
    "tipo" "TipoItemCotizacion" NOT NULL,
    "descripcion" VARCHAR(255) NOT NULL,
    "cantidad" INTEGER NOT NULL DEFAULT 1,
    "precio_unitario" DECIMAL(10,2) NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "cotizacion_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cobros_plataforma_estado_fecha_vencimiento_idx" ON "cobros_plataforma"("estado", "fecha_vencimiento");

-- CreateIndex
CREATE INDEX "cobros_plataforma_empresa_id_idx" ON "cobros_plataforma"("empresa_id");

-- CreateIndex
CREATE UNIQUE INDEX "cobros_plataforma_empresa_id_concepto_periodo_key" ON "cobros_plataforma"("empresa_id", "concepto", "periodo");

-- CreateIndex
CREATE INDEX "pagos_plataforma_cobro_id_idx" ON "pagos_plataforma"("cobro_id");

-- CreateIndex
CREATE INDEX "pagos_plataforma_fecha_idx" ON "pagos_plataforma"("fecha");

-- CreateIndex
CREATE INDEX "cobro_eventos_cobro_id_fecha_idx" ON "cobro_eventos"("cobro_id", "fecha");

-- CreateIndex
CREATE INDEX "cobro_eventos_fecha_idx" ON "cobro_eventos"("fecha");

-- CreateIndex
CREATE UNIQUE INDEX "cotizaciones_numero_key" ON "cotizaciones"("numero");

-- CreateIndex
CREATE INDEX "cotizaciones_estado_idx" ON "cotizaciones"("estado");

-- CreateIndex
CREATE INDEX "cotizacion_items_cotizacion_id_orden_idx" ON "cotizacion_items"("cotizacion_id", "orden");

-- AddForeignKey
ALTER TABLE "empresa_suscripciones" ADD CONSTRAINT "empresa_suscripciones_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cobros_plataforma" ADD CONSTRAINT "cobros_plataforma_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cobros_plataforma" ADD CONSTRAINT "cobros_plataforma_cotizacion_id_fkey" FOREIGN KEY ("cotizacion_id") REFERENCES "cotizaciones"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagos_plataforma" ADD CONSTRAINT "pagos_plataforma_cobro_id_fkey" FOREIGN KEY ("cobro_id") REFERENCES "cobros_plataforma"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cobro_eventos" ADD CONSTRAINT "cobro_eventos_cobro_id_fkey" FOREIGN KEY ("cobro_id") REFERENCES "cobros_plataforma"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cotizaciones" ADD CONSTRAINT "cotizaciones_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cotizaciones" ADD CONSTRAINT "cotizaciones_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "planes_plataforma"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cotizacion_items" ADD CONSTRAINT "cotizacion_items_cotizacion_id_fkey" FOREIGN KEY ("cotizacion_id") REFERENCES "cotizaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

