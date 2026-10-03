-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "EstadoSocio" AS ENUM ('ACTIVO', 'INACTIVO');

-- CreateEnum
CREATE TYPE "EstadoMembresia" AS ENUM ('DISPONIBLE', 'OCULTO');

-- CreateEnum
CREATE TYPE "EstadoPago" AS ENUM ('PAGADO', 'PENDIENTE', 'VENCIDO');

-- CreateEnum
CREATE TYPE "MetodoPago" AS ENUM ('EFECTIVO', 'TARJETA', 'TRANSFERENCIA', 'YAPE_PLIN');

-- CreateEnum
CREATE TYPE "TipoMovimientoInventario" AS ENUM ('ENTRADA', 'SALIDA', 'AJUSTE');

-- CreateEnum
CREATE TYPE "TipoComprobante" AS ENUM ('BOLETA', 'FACTURA', 'NOTA_VENTA');

-- CreateEnum
CREATE TYPE "EstadoSesion" AS ENUM ('ABIERTA', 'CUADRADA', 'FALTANTE', 'SOBRANTE');

-- CreateEnum
CREATE TYPE "TipoMovimientoCaja" AS ENUM ('EGRESO', 'RETIRO_FONDOS');

-- CreateEnum
CREATE TYPE "EstadoSolicitud" AS ENUM ('PENDIENTE', 'APROBADA', 'RECHAZADA', 'ENTREGADO');

-- CreateTable
CREATE TABLE "usuarios" (
    "id" SERIAL NOT NULL,
    "username" VARCHAR(255) NOT NULL,
    "password" VARCHAR(255) NOT NULL,
    "rol_id" INTEGER NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "intentos_fallidos" INTEGER NOT NULL DEFAULT 0,
    "pin_admin" VARCHAR(64),
    "creado_por" VARCHAR(50),
    "fecha_creacion" TIMESTAMP(6),
    "modificado_por" VARCHAR(50),
    "fecha_modificacion" TIMESTAMP(6),

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" SERIAL NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "descripcion" VARCHAR(255),
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permisos" (
    "id" SERIAL NOT NULL,
    "codigo" VARCHAR(100) NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "descripcion" VARCHAR(255),
    "modulo" VARCHAR(50) NOT NULL,

    CONSTRAINT "permisos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rol_permiso" (
    "rol_id" INTEGER NOT NULL,
    "permiso_id" INTEGER NOT NULL,

    CONSTRAINT "rol_permiso_pkey" PRIMARY KEY ("rol_id","permiso_id")
);

-- CreateTable
CREATE TABLE "socios" (
    "id" SERIAL NOT NULL,
    "nombre_completo" VARCHAR(150) NOT NULL,
    "dni" VARCHAR(8) NOT NULL,
    "ruc" VARCHAR(11),
    "razon_social" VARCHAR(200),
    "telefono" VARCHAR(15),
    "email" VARCHAR(150),
    "fecha_nacimiento" DATE,
    "estado" "EstadoSocio" NOT NULL,
    "face_descriptor" TEXT,
    "creado_por" VARCHAR(50),
    "fecha_creacion" TIMESTAMP(6),
    "modificado_por" VARCHAR(50),
    "fecha_modificacion" TIMESTAMP(6),

    CONSTRAINT "socios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "membresias" (
    "id" SERIAL NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "precio" DECIMAL(10,2) NOT NULL,
    "precio_cuota" DECIMAL(10,2),
    "frecuencia_cobro_dias" INTEGER,
    "duracion_dias" INTEGER NOT NULL,
    "descripcion" VARCHAR(255),
    "imagen_url" VARCHAR(500),
    "permite_congelamiento" BOOLEAN NOT NULL DEFAULT true,
    "mostrar_en_catalogo" BOOLEAN NOT NULL DEFAULT false,
    "estado" "EstadoMembresia" NOT NULL,
    "creado_por" VARCHAR(50),
    "fecha_creacion" TIMESTAMP(6),
    "modificado_por" VARCHAR(50),
    "fecha_modificacion" TIMESTAMP(6),

    CONSTRAINT "membresias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suscripciones" (
    "id" SERIAL NOT NULL,
    "socio_id" INTEGER NOT NULL,
    "membresia_id" INTEGER NOT NULL,
    "fecha_inicio" DATE NOT NULL,
    "fecha_fin" DATE NOT NULL,
    "estado_pago" "EstadoPago" NOT NULL,
    "fecha_proximo_cobro" DATE,
    "esta_congelada" BOOLEAN NOT NULL DEFAULT false,
    "fecha_congelacion" DATE,
    "dias_acumulados_pausa" INTEGER NOT NULL DEFAULT 0,
    "motivo_congelacion" VARCHAR(255),
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "suscripciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "congelamientos" (
    "id" SERIAL NOT NULL,
    "suscripcion_id" INTEGER NOT NULL,
    "fecha_inicio" DATE NOT NULL,
    "fecha_fin" DATE NOT NULL,
    "motivo" VARCHAR(255),

    CONSTRAINT "congelamientos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pagos" (
    "id" SERIAL NOT NULL,
    "suscripcion_id" INTEGER NOT NULL,
    "monto" DECIMAL(10,2) NOT NULL,
    "fecha_pago" TIMESTAMP(6) NOT NULL,
    "metodo_pago" "MetodoPago" NOT NULL,
    "comentario" VARCHAR(255),
    "venta_id" INTEGER,

    CONSTRAINT "pagos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asistencias" (
    "id" SERIAL NOT NULL,
    "socio_id" INTEGER NOT NULL,
    "fecha_hora_ingreso" TIMESTAMP(6) NOT NULL,

    CONSTRAINT "asistencias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categorias_producto" (
    "id" SERIAL NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "categorias_producto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "productos" (
    "id" SERIAL NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    "categoria_id" INTEGER,
    "descripcion" VARCHAR(500),
    "imagen_url" VARCHAR(255),
    "precio" DECIMAL(10,2) NOT NULL,
    "stock" INTEGER NOT NULL,
    "stock_minimo" INTEGER NOT NULL DEFAULT 5,
    "fecha_vencimiento" DATE,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_por" VARCHAR(50),
    "fecha_creacion" TIMESTAMP(6),
    "modificado_por" VARCHAR(50),
    "fecha_modificacion" TIMESTAMP(6),

    CONSTRAINT "productos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movimientos_inventario" (
    "id" SERIAL NOT NULL,
    "producto_id" INTEGER NOT NULL,
    "tipo" "TipoMovimientoInventario" NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "stock_anterior" INTEGER NOT NULL,
    "stock_nuevo" INTEGER NOT NULL,
    "motivo" VARCHAR(500),
    "referencia" VARCHAR(255),
    "fecha_creacion" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movimientos_inventario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ventas" (
    "id" SERIAL NOT NULL,
    "sesion_id" INTEGER,
    "socio_id" INTEGER,
    "fecha" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "total" DECIMAL(10,2) NOT NULL,
    "total_efectivo" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "metodo_pago" "MetodoPago",
    "tipo_comprobante" "TipoComprobante" NOT NULL,
    "serie" VARCHAR(4),
    "correlativo" INTEGER,
    "codigo_hash" VARCHAR(100),
    "estado_sunat" VARCHAR(255),
    "cliente_nombre" VARCHAR(255),
    "cliente_documento" VARCHAR(20),
    "enlace_pdf_ticket" VARCHAR(500),
    "enlace_pdf_a4" VARCHAR(500),
    "enlace_xml_sin_firmar" VARCHAR(500),
    "enlace_xml_firmado" VARCHAR(500),
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "motivo_anulacion" VARCHAR(255),
    "anulado_por" VARCHAR(100),
    "anulado_at" TIMESTAMP(6),
    "creado_por" VARCHAR(50),
    "fecha_creacion" TIMESTAMP(6),
    "modificado_por" VARCHAR(50),
    "fecha_modificacion" TIMESTAMP(6),

    CONSTRAINT "ventas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "detalle_ventas" (
    "id" SERIAL NOT NULL,
    "venta_id" INTEGER NOT NULL,
    "producto_id" INTEGER NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "precio_unitario" DECIMAL(10,2) NOT NULL,
    "subtotal" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "detalle_ventas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pagos_venta" (
    "id" SERIAL NOT NULL,
    "venta_id" INTEGER NOT NULL,
    "metodo_pago" "MetodoPago" NOT NULL,
    "monto" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "pagos_venta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sesiones_caja" (
    "id" SERIAL NOT NULL,
    "turno" VARCHAR(50) NOT NULL DEFAULT 'General',
    "username" VARCHAR(100) NOT NULL,
    "apertura_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cierre_at" TIMESTAMP(6),
    "monto_inicial" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "monto_final_esperado" DECIMAL(10,2),
    "monto_final_real" DECIMAL(10,2),
    "diferencia" DECIMAL(10,2),
    "fondo_para_siguiente" DECIMAL(10,2) DEFAULT 0,
    "estado" "EstadoSesion" NOT NULL DEFAULT 'ABIERTA',
    "observaciones" VARCHAR(500),
    "resumen_json" TEXT,

    CONSTRAINT "sesiones_caja_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movimientos_caja" (
    "id" SERIAL NOT NULL,
    "sesion_id" INTEGER NOT NULL,
    "tipo" "TipoMovimientoCaja" NOT NULL,
    "descripcion" VARCHAR(255) NOT NULL,
    "monto" DECIMAL(10,2) NOT NULL,
    "username" VARCHAR(100) NOT NULL,
    "autorizado_por" VARCHAR(100),
    "fecha" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movimientos_caja_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "log_anulaciones" (
    "id" SERIAL NOT NULL,
    "venta_id" INTEGER NOT NULL,
    "sesion_id" INTEGER,
    "motivo" VARCHAR(500) NOT NULL,
    "anulado_por" VARCHAR(100) NOT NULL,
    "monto_devuelto_efectivo" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "fecha" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "log_anulaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "solicitudes_membresia" (
    "id" SERIAL NOT NULL,
    "dni" VARCHAR(15) NOT NULL,
    "nombre_completo" VARCHAR(150) NOT NULL,
    "telefono" VARCHAR(15),
    "email" VARCHAR(150),
    "numero_operacion" VARCHAR(50),
    "membresia_id" INTEGER NOT NULL,
    "comprobante_url" VARCHAR(500),
    "estado" "EstadoSolicitud" NOT NULL DEFAULT 'PENDIENTE',
    "fecha_solicitud" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "solicitudes_membresia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "solicitudes_producto" (
    "id" SERIAL NOT NULL,
    "dni" VARCHAR(15) NOT NULL,
    "nombre_completo" VARCHAR(150) NOT NULL,
    "telefono" VARCHAR(15),
    "email" VARCHAR(150),
    "numero_operacion" VARCHAR(50),
    "total" DECIMAL(10,2) NOT NULL,
    "comprobante_url" VARCHAR(500),
    "estado" "EstadoSolicitud" NOT NULL DEFAULT 'PENDIENTE',
    "fecha_solicitud" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "venta_id" INTEGER,

    CONSTRAINT "solicitudes_producto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "detalle_solicitud_producto" (
    "id" SERIAL NOT NULL,
    "producto_id" INTEGER NOT NULL,
    "solicitud_producto_id" INTEGER,
    "cantidad" INTEGER NOT NULL,
    "precio_unitario" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "detalle_solicitud_producto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "configuracion_web" (
    "id" SERIAL NOT NULL,
    "logo_url" VARCHAR(255),
    "yape_number" VARCHAR(9),
    "yape_titular" VARCHAR(255),
    "numero_cuenta" VARCHAR(255),
    "cuenta_titular" VARCHAR(255),
    "yape_nombre" VARCHAR(255),
    "cci_number" VARCHAR(255),

    CONSTRAINT "configuracion_web_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cierres_caja" (
    "id" SERIAL NOT NULL,
    "fecha" DATE NOT NULL,
    "username" VARCHAR(100) NOT NULL,
    "monto_inicial" DECIMAL(10,2) NOT NULL,
    "monto_final_esperado" DECIMAL(10,2),
    "monto_final_real" DECIMAL(10,2),
    "diferencia" DECIMAL(10,2),
    "estado" VARCHAR(20) NOT NULL,
    "observaciones" VARCHAR(500),
    "created_at" TIMESTAMP(6) NOT NULL,
    "closed_at" TIMESTAMP(6),
    "resumen_json" TEXT,

    CONSTRAINT "cierres_caja_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "egresos" (
    "id" SERIAL NOT NULL,
    "descripcion" VARCHAR(255) NOT NULL,
    "monto" DECIMAL(10,2) NOT NULL,
    "fecha" TIMESTAMP(6) NOT NULL,
    "username" VARCHAR(100) NOT NULL,

    CONSTRAINT "egresos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "slider_web" (
    "id" SERIAL NOT NULL,
    "imagen_url" VARCHAR(255) NOT NULL,
    "titulo" VARCHAR(255),
    "descripcion" VARCHAR(500),
    "enlace_url" VARCHAR(255),
    "texto_boton" VARCHAR(255),

    CONSTRAINT "slider_web_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_username_key" ON "usuarios"("username");

-- CreateIndex
CREATE UNIQUE INDEX "roles_nombre_key" ON "roles"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "permisos_codigo_key" ON "permisos"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "socios_dni_key" ON "socios"("dni");

-- CreateIndex
CREATE UNIQUE INDEX "socios_ruc_key" ON "socios"("ruc");

-- CreateIndex
CREATE UNIQUE INDEX "membresias_nombre_key" ON "membresias"("nombre");

-- CreateIndex
CREATE INDEX "suscripciones_socio_id_idx" ON "suscripciones"("socio_id");

-- CreateIndex
CREATE UNIQUE INDEX "pagos_venta_id_key" ON "pagos"("venta_id");

-- CreateIndex
CREATE INDEX "asistencias_fecha_hora_ingreso_idx" ON "asistencias"("fecha_hora_ingreso");

-- CreateIndex
CREATE UNIQUE INDEX "categorias_producto_nombre_key" ON "categorias_producto"("nombre");

-- CreateIndex
CREATE INDEX "ventas_fecha_idx" ON "ventas"("fecha");

-- CreateIndex
CREATE INDEX "ventas_serie_correlativo_idx" ON "ventas"("serie", "correlativo");

-- CreateIndex
CREATE UNIQUE INDEX "cierres_caja_fecha_key" ON "cierres_caja"("fecha");

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_rol_id_fkey" FOREIGN KEY ("rol_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rol_permiso" ADD CONSTRAINT "rol_permiso_rol_id_fkey" FOREIGN KEY ("rol_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rol_permiso" ADD CONSTRAINT "rol_permiso_permiso_id_fkey" FOREIGN KEY ("permiso_id") REFERENCES "permisos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suscripciones" ADD CONSTRAINT "suscripciones_socio_id_fkey" FOREIGN KEY ("socio_id") REFERENCES "socios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suscripciones" ADD CONSTRAINT "suscripciones_membresia_id_fkey" FOREIGN KEY ("membresia_id") REFERENCES "membresias"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "congelamientos" ADD CONSTRAINT "congelamientos_suscripcion_id_fkey" FOREIGN KEY ("suscripcion_id") REFERENCES "suscripciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_suscripcion_id_fkey" FOREIGN KEY ("suscripcion_id") REFERENCES "suscripciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_venta_id_fkey" FOREIGN KEY ("venta_id") REFERENCES "ventas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asistencias" ADD CONSTRAINT "asistencias_socio_id_fkey" FOREIGN KEY ("socio_id") REFERENCES "socios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "productos" ADD CONSTRAINT "productos_categoria_id_fkey" FOREIGN KEY ("categoria_id") REFERENCES "categorias_producto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_inventario" ADD CONSTRAINT "movimientos_inventario_producto_id_fkey" FOREIGN KEY ("producto_id") REFERENCES "productos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ventas" ADD CONSTRAINT "ventas_sesion_id_fkey" FOREIGN KEY ("sesion_id") REFERENCES "sesiones_caja"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ventas" ADD CONSTRAINT "ventas_socio_id_fkey" FOREIGN KEY ("socio_id") REFERENCES "socios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalle_ventas" ADD CONSTRAINT "detalle_ventas_venta_id_fkey" FOREIGN KEY ("venta_id") REFERENCES "ventas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalle_ventas" ADD CONSTRAINT "detalle_ventas_producto_id_fkey" FOREIGN KEY ("producto_id") REFERENCES "productos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagos_venta" ADD CONSTRAINT "pagos_venta_venta_id_fkey" FOREIGN KEY ("venta_id") REFERENCES "ventas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_caja" ADD CONSTRAINT "movimientos_caja_sesion_id_fkey" FOREIGN KEY ("sesion_id") REFERENCES "sesiones_caja"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "log_anulaciones" ADD CONSTRAINT "log_anulaciones_venta_id_fkey" FOREIGN KEY ("venta_id") REFERENCES "ventas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "log_anulaciones" ADD CONSTRAINT "log_anulaciones_sesion_id_fkey" FOREIGN KEY ("sesion_id") REFERENCES "sesiones_caja"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes_membresia" ADD CONSTRAINT "solicitudes_membresia_membresia_id_fkey" FOREIGN KEY ("membresia_id") REFERENCES "membresias"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes_producto" ADD CONSTRAINT "solicitudes_producto_venta_id_fkey" FOREIGN KEY ("venta_id") REFERENCES "ventas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalle_solicitud_producto" ADD CONSTRAINT "detalle_solicitud_producto_producto_id_fkey" FOREIGN KEY ("producto_id") REFERENCES "productos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalle_solicitud_producto" ADD CONSTRAINT "detalle_solicitud_producto_solicitud_producto_id_fkey" FOREIGN KEY ("solicitud_producto_id") REFERENCES "solicitudes_producto"("id") ON DELETE CASCADE ON UPDATE CASCADE;
