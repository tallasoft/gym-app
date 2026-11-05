-- Optimización del Módulo de Caja para Producción
-- 1. Agregar columna caja_fisica_id para soporte Multi-Caja
ALTER TABLE "caja"."sesiones_caja" ADD COLUMN IF NOT EXISTS "caja_fisica_id" INTEGER NOT NULL DEFAULT 1;

-- 2. Migración del campo resumen_json a JSONB nativo con conversión segura
ALTER TABLE "caja"."sesiones_caja" ALTER COLUMN "resumen_json" TYPE JSONB USING (
  CASE 
    WHEN "resumen_json" IS NULL OR "resumen_json" = '' THEN NULL 
    ELSE "resumen_json"::jsonb 
  END
);

ALTER TABLE "caja"."cierres_caja" ALTER COLUMN "resumen_json" TYPE JSONB USING (
  CASE 
    WHEN "resumen_json" IS NULL OR "resumen_json" = '' THEN NULL 
    ELSE "resumen_json"::jsonb 
  END
);

-- 3. Índice único parcial para prevención absoluta de Race Conditions en apertura concurrente:
-- Impide que dos cajeros o dos clics simultáneos creen múltiples cajas ABIERTAS en la misma empresa.
CREATE UNIQUE INDEX IF NOT EXISTS "unica_caja_abierta_por_empresa_y_caja"
ON "caja"."sesiones_caja" ("empresa_id", "caja_fisica_id")
WHERE "estado" = 'ABIERTA';

-- 4. Índice compuesto de búsqueda rápida para estado y caja física
CREATE INDEX IF NOT EXISTS "sesiones_caja_empresa_caja_estado_idx"
ON "caja"."sesiones_caja" ("empresa_id", "caja_fisica_id", "estado");

