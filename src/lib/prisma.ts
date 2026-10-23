import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "@/generated/prisma/client";
import { empresaActual } from "@/lib/tenant";

function createClient() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL no está configurada");
  const adapter = new PrismaPg({ connectionString: url });
  return new PrismaClient({ adapter });
}

const globalForPrisma = globalThis as unknown as { prismaBase?: ReturnType<typeof createClient> };

/**
 * Cliente SIN filtro de empresa. Úsalo solo para operaciones de plataforma
 * (gestión de empresas, login, crons que recorren empresas). Nunca en módulos del gimnasio.
 */
export const prismaBase = globalForPrisma.prismaBase ?? createClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prismaBase = prismaBase;

/** Modelos que pertenecen a una empresa (tienen empresa_id). */
export const MODELOS_EMPRESA = new Set<Prisma.ModelName>([
  "Usuario",
  "Rol",
  "Socio",
  "Membresia",
  "Suscripcion",
  "Congelamiento",
  "Pago",
  "Asistencia",
  "CategoriaProducto",
  "Producto",
  "MovimientoInventario",
  "Venta",
  "SesionCaja",
  "MovimientoCaja",
  "LogAnulacion",
  "SolicitudMembresia",
  "SolicitudProducto",
  "ConfiguracionWeb",
  "SliderWeb",
  "CierreCajaLegacy",
  "EgresoLegacy",
]);

const CON_WHERE = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "delete",
  "deleteMany",
  "upsert",
]);

type Data = Record<string, unknown>;

function conEmpresa(data: Data | undefined, empresaId: number, model: string): Data {
  const actual = data?.empresaId;
  if (actual !== undefined && actual !== empresaId) {
    throw new Error(`Intento de escribir ${model} en otra empresa (${String(actual)} ≠ ${empresaId}).`);
  }
  return { ...(data ?? {}), empresaId };
}

/**
 * Cliente con aislamiento multiempresa: añade `empresaId` de la sesión a todo filtro y
 * a toda creación en los modelos de negocio, de modo que una empresa nunca lee ni
 * modifica datos de otra aunque una consulta olvide filtrar.
 */
export const prisma = prismaBase.$extends({
  name: "multiempresa",
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        if (!MODELOS_EMPRESA.has(model as Prisma.ModelName)) return query(args);
        const empresaId = await empresaActual();
        const a = { ...(args as Data) };

        if (CON_WHERE.has(operation)) {
          a.where = { ...((a.where as Data | undefined) ?? {}), empresaId };
        }
        if (operation === "create") a.data = conEmpresa(a.data as Data, empresaId, model);
        if (operation === "createMany" || operation === "createManyAndReturn") {
          a.data = Array.isArray(a.data)
            ? (a.data as Data[]).map((d) => conEmpresa(d, empresaId, model))
            : conEmpresa(a.data as Data, empresaId, model);
        }
        if (operation === "upsert") a.create = conEmpresa(a.create as Data, empresaId, model);
        if ((operation === "update" || operation === "updateMany") && (a.data as Data)?.empresaId !== undefined) {
          conEmpresa(a.data as Data, empresaId, model); // no se permite mover registros de empresa
        }
        return query(a as typeof args);
      },
    },
  },
});

/** Cliente transaccional del cliente con aislamiento. */
export type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
