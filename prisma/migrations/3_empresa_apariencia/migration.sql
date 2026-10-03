-- Marca visual por empresa (color principal y tipografía), configurable desde el panel central.
CREATE TABLE "empresa_apariencia" (
    "empresa_id" INTEGER NOT NULL,
    "color_primario" VARCHAR(7),
    "tipografia" VARCHAR(40),
    "fecha_modificacion" TIMESTAMP(6),

    CONSTRAINT "empresa_apariencia_pkey" PRIMARY KEY ("empresa_id")
);

ALTER TABLE "empresa_apariencia"
    ADD CONSTRAINT "empresa_apariencia_empresa_id_fkey"
    FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
