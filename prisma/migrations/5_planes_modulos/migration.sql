-- Planes más detallados (implementación, consultas, soporte, características) y módulos por plan /
-- por empresa. Valores comerciales tomados del cotizador (Cotizador_Gym_Manager.xlsx).

-- 1. Detalle de los planes
ALTER TABLE "planes_plataforma"
    ADD COLUMN "precio_implementacion" DECIMAL(10,2) NOT NULL DEFAULT 0,
    ADD COLUMN "consultas_mes" INTEGER,
    ADD COLUMN "soporte" VARCHAR(150),
    ADD COLUMN "destacado" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "orden" INTEGER NOT NULL DEFAULT 0;

-- 2. Catálogo de módulos
CREATE TABLE "modulos_plataforma" (
    "codigo" VARCHAR(30) NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "descripcion" VARCHAR(255),
    "orden" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "modulos_plataforma_pkey" PRIMARY KEY ("codigo")
);
INSERT INTO "modulos_plataforma" ("codigo", "nombre", "descripcion", "orden") VALUES
    ('FACTURACION', 'Facturación electrónica SUNAT', 'Boletas y facturas electrónicas enviadas a SUNAT desde el punto de venta.', 1),
    ('CONSULTAS', 'Consultas DNI / RUC', 'Autocompleta nombres y razón social de socios y clientes (RENIEC / SUNAT).', 2),
    ('CATALOGO', 'Tienda online y catálogo', 'Catálogo público, solicitudes online de planes y productos, y pagos Yape / BCP con voucher.', 3),
    ('CORREOS', 'Correos automáticos', 'Avisos de vencimiento, confirmaciones de plan y estado de pedidos por correo.', 4);

CREATE TABLE "plan_modulos" (
    "plan_id" INTEGER NOT NULL,
    "modulo_codigo" VARCHAR(30) NOT NULL,
    CONSTRAINT "plan_modulos_pkey" PRIMARY KEY ("plan_id", "modulo_codigo")
);
ALTER TABLE "plan_modulos" ADD CONSTRAINT "plan_modulos_plan_id_fkey"
    FOREIGN KEY ("plan_id") REFERENCES "planes_plataforma"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "plan_modulos" ADD CONSTRAINT "plan_modulos_modulo_codigo_fkey"
    FOREIGN KEY ("modulo_codigo") REFERENCES "modulos_plataforma"("codigo") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "empresa_modulos" (
    "empresa_id" INTEGER NOT NULL,
    "modulo_codigo" VARCHAR(30) NOT NULL,
    "activo" BOOLEAN NOT NULL,
    "motivo" VARCHAR(255),
    "usuario" VARCHAR(100),
    "fecha_modificacion" TIMESTAMP(6),
    CONSTRAINT "empresa_modulos_pkey" PRIMARY KEY ("empresa_id", "modulo_codigo")
);
ALTER TABLE "empresa_modulos" ADD CONSTRAINT "empresa_modulos_empresa_id_fkey"
    FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "empresa_modulos" ADD CONSTRAINT "empresa_modulos_modulo_codigo_fkey"
    FOREIGN KEY ("modulo_codigo") REFERENCES "modulos_plataforma"("codigo") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "plan_caracteristicas" (
    "id" SERIAL NOT NULL,
    "plan_id" INTEGER NOT NULL,
    "texto" VARCHAR(255) NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "plan_caracteristicas_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "plan_caracteristicas_plan_id_orden_idx" ON "plan_caracteristicas"("plan_id", "orden");
ALTER TABLE "plan_caracteristicas" ADD CONSTRAINT "plan_caracteristicas_plan_id_fkey"
    FOREIGN KEY ("plan_id") REFERENCES "planes_plataforma"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 3. Planes base: crea Pro y Enterprise si faltan y completa el detalle solo donde no se editó
INSERT INTO "planes_plataforma" ("codigo", "nombre", "descripcion")
SELECT v.codigo, v.nombre, v.descripcion FROM (VALUES
    ('BASICO', 'Básico', 'Gestión del gimnasio sin facturación electrónica ni tienda online'),
    ('PRO', 'Pro', 'Facturación electrónica, tienda online y correos automáticos'),
    ('ENTERPRISE', 'Enterprise', 'Sin límites, soporte 24/7 y asistencia dedicada')
) AS v(codigo, nombre, descripcion)
WHERE NOT EXISTS (SELECT 1 FROM "planes_plataforma" p WHERE p."codigo" = v.codigo);

UPDATE "planes_plataforma" SET "orden" = 1, "consultas_mes" = 10, "soporte" = 'Soporte por WhatsApp en horario laboral'
WHERE "codigo" = 'BASICO';
UPDATE "planes_plataforma" SET "orden" = 2, "destacado" = true, "consultas_mes" = 1000, "precio_implementacion" = 450,
    "soporte" = 'Soporte prioritario por WhatsApp / ticket'
WHERE "codigo" = 'PRO';
UPDATE "planes_plataforma" SET "orden" = 3, "consultas_mes" = 10000, "precio_implementacion" = 650,
    "soporte" = 'Soporte 24/7 remoto y asistencia dedicada'
WHERE "codigo" = 'ENTERPRISE';
-- Precio y límites del cotizador solo si el plan aún tiene los valores por defecto
UPDATE "planes_plataforma" SET "precio_mensual" = 309, "max_socios" = 500, "max_usuarios" = 10
WHERE "codigo" = 'PRO' AND "precio_mensual" = 0 AND "max_socios" IS NULL AND "max_usuarios" IS NULL;
UPDATE "planes_plataforma" SET "precio_mensual" = 489
WHERE "codigo" = 'ENTERPRISE' AND "precio_mensual" = 0;

-- Módulos por plan: Básico solo consultas y correos; el resto, todos
INSERT INTO "plan_modulos" ("plan_id", "modulo_codigo")
SELECT p."id", m."codigo" FROM "planes_plataforma" p CROSS JOIN "modulos_plataforma" m
WHERE p."codigo" <> 'BASICO' OR m."codigo" IN ('CONSULTAS', 'CORREOS');

-- Características (lo que se lista en la cotización)
INSERT INTO "plan_caracteristicas" ("plan_id", "texto", "orden")
SELECT p."id", c.texto, c.orden FROM "planes_plataforma" p
JOIN (VALUES
    ('BASICO', 'Dashboard y KPIs: asistencias, vencimientos e ingresos', 1),
    ('BASICO', 'Control de acceso por DNI con validación y congelamiento de membresías', 2),
    ('BASICO', 'Suscripciones, ventas en cuotas y renovaciones', 3),
    ('BASICO', 'Punto de venta (POS), inventario y kardex', 4),
    ('BASICO', 'Base de datos en la nube con respaldos automáticos', 5),
    ('PRO', 'Hasta 500 socios y 10 usuarios', 1),
    ('PRO', 'Consulta de DNI/RUC (hasta 1,000/mes) y facturación electrónica SUNAT (1 empresa)', 2),
    ('PRO', 'Tienda online y catálogo en subdominio (gym.pukio.lat/su-gym)', 3),
    ('PRO', 'Solicitudes online y pagos Yape / BCP con voucher', 4),
    ('PRO', 'Correos automáticos de vencimientos, claves y recibos', 5),
    ('PRO', 'Almacenamiento de fotos de socios, vouchers y catálogo', 6),
    ('PRO', 'Hosting web de alta disponibilidad y base de datos con respaldos', 7),
    ('ENTERPRISE', 'Socios y usuarios ilimitados', 1),
    ('ENTERPRISE', 'Todo lo del plan Pro', 2),
    ('ENTERPRISE', 'Consultas DNI/RUC de alto volumen y facturación electrónica SUNAT', 3),
    ('ENTERPRISE', 'Base de datos y hosting de alto rendimiento', 4),
    ('ENTERPRISE', 'Soporte 24/7 remoto y asistencia dedicada', 5)
) AS c(codigo, texto, orden) ON c.codigo = p."codigo";

-- 4. Las empresas existentes conservan todos los módulos que ya usaban (aunque su plan no los incluya)
INSERT INTO "empresa_modulos" ("empresa_id", "modulo_codigo", "activo", "motivo", "usuario", "fecha_modificacion")
SELECT e."id", m."codigo", true, 'Incluido antes de los módulos por plan', 'migracion', NOW()
FROM "empresas" e CROSS JOIN "modulos_plataforma" m
WHERE NOT EXISTS (
    SELECT 1 FROM "plan_modulos" pm WHERE pm."plan_id" = e."plan_id" AND pm."modulo_codigo" = m."codigo"
);
