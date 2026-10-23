import "server-only";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import { prismaBase } from "@/lib/prisma";
import { fail } from "@/lib/action";
import { addDays, ahoraUtc, nowLocal, today } from "@/lib/dates";
import { num } from "@/lib/serialize";
import { round2 } from "@/lib/utils";
import { ROL_ADMIN } from "@/lib/permissions";
import { passwordSchema, pinSchema } from "@/lib/validation";
import {
  PLAN_POR_DEFECTO,
  crearAdministrador,
  inicializarEmpresa,
  planIdPorCodigo,
  sincronizarPermisos,
  sincronizarPlanes,
} from "@/server/provision";
import { verificarLimite } from "@/server/limites";
import { borrarCarpeta, carpetaEmpresa, reubicarEnEmpresa } from "@/server/storage";
import { CLAVES_TIPOGRAFIA, COLOR_HEX_RE } from "@/lib/tipografias";
import { CODIGOS_MODULO, MODULOS } from "@/lib/modulos";
import { modulosDeEmpresa } from "@/server/modulos";

// ───────────────────────────── Validación ─────────────────────────────

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "El código debe tener al menos 3 caracteres")
  .max(40, "El código es demasiado largo")
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "El código solo puede tener minúsculas, números y guiones (ej. the-jungle)");

const textoOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

const datosEmpresa = {
  nombre: z.string().trim().min(2, "Ingresa el nombre comercial").max(150),
  razonSocial: textoOpcional(200),
  ruc: z
    .string()
    .trim()
    .regex(/^(10|20)\d{9}$/, "El RUC debe tener 11 dígitos y empezar con 10 o 20")
    .nullish()
    .or(z.literal("").transform(() => null)),
  direccion: textoOpcional(255),
  telefono: z.string().trim().regex(/^\d{9}$/, "El teléfono debe tener 9 dígitos").nullish().or(z.literal("").transform(() => null)),
  email: z.string().trim().email("Correo inválido").max(150).nullish().or(z.literal("").transform(() => null)),
  logoUrl: textoOpcional(500),
  /** Código de un plan de planes_plataforma (BASICO, PRO, …) */
  plan: z.string().trim().toUpperCase().max(30).optional(),
  /** Se guarda en empresa_integraciones */
  mailFromName: textoOpcional(100),
};

export const crearEmpresaSchema = z.object({
  slug: slugSchema,
  ...datosEmpresa,
  admin: z.object({
    username: z.string().trim().regex(/^[a-zA-Z0-9._]{4,}$/, "Usuario: mínimo 4 caracteres (letras, números, punto o guion bajo)"),
    password: passwordSchema,
    pin: pinSchema.nullish().or(z.literal("").transform(() => null)),
  }),
});

/** Credenciales: string = guardar, "" o null = borrar, ausente = no tocar. */
const credencial = (max: number) => z.string().trim().max(max).nullish();

export const actualizarEmpresaSchema = z
  .object({
    ...datosEmpresa,
    /** Cambiar el código cambia las URLs de login (usuario@código) y del catálogo */
    slug: slugSchema.optional(),
    nombre: datosEmpresa.nombre.optional(),
    activo: z.boolean().optional(),
    motivoSuspension: textoOpcional(255),
    facturacionRuc: z.string().trim().regex(/^(10|20)\d{9}$/, "RUC emisor inválido").nullish().or(z.literal("").transform(() => null)),
    facturacionApiKey: credencial(255),
    consultaApiToken: credencial(4000),
    /** Apariencia (empresa_apariencia): null = tema por defecto */
    colorPrimario: z.string().trim().regex(COLOR_HEX_RE, "Color inválido (formato #RRGGBB)").nullish().or(z.literal("").transform(() => null)),
    tipografia: z.enum(CLAVES_TIPOGRAFIA, { message: "Tipografía no disponible" }).nullish().or(z.literal("").transform(() => null)),
    /**
     * Ajustes de módulos para esta empresa: activo true = activarlo aunque el plan no lo incluya,
     * false = desactivarlo aunque el plan lo incluya, null = volver a lo que diga el plan.
     */
    modulos: z
      .array(
        z.object({
          codigo: z.enum(CODIGOS_MODULO, { message: "Módulo no válido" }),
          activo: z.boolean().nullable(),
          motivo: z.string().trim().max(255).nullish(),
        }),
      )
      .max(MODULOS.length),
  })
  .partial();

export const usuarioPlataformaSchema = z.object({
  username: z.string().trim().regex(/^[a-zA-Z0-9._]{4,}$/, "Usuario: mínimo 4 caracteres (letras, números, punto o guion bajo)"),
  password: passwordSchema,
  pin: pinSchema.nullish().or(z.literal("").transform(() => null)),
});

export const actualizarUsuarioSchema = z.object({
  password: passwordSchema.optional(),
  pin: pinSchema.optional(),
  activo: z.boolean().optional(),
});

// ───────────────────────────── Métricas ─────────────────────────────

export type MetricasEmpresa = {
  sociosActivos: number;
  suscripcionesVigentes: number;
  ingresosHoy: number;
  ingresosMes: number;
  ventasMes: number;
  asistenciasHoy: number;
  usuariosActivos: number;
  solicitudesPendientes: number;
  ultimaVenta: Date | null;
};

function inicioMes() {
  const h = today();
  return new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth(), 1));
}

/** Métricas agregadas por empresa (una consulta por indicador, no por empresa). */
async function metricas(ids: number[]): Promise<Map<number, MetricasEmpresa>> {
  const hoy = today();
  const mes = inicioMes();
  const enIds = { empresaId: { in: ids } };
  const [socios, susc, ventasMes, ventasHoy, asist, usuarios, solM, solP, ultima] = await Promise.all([
    prismaBase.socio.groupBy({ by: ["empresaId"], where: { ...enIds, estado: "ACTIVO" }, _count: { _all: true } }),
    prismaBase.suscripcion.groupBy({
      by: ["empresaId"],
      where: { ...enIds, activo: true, fechaInicio: { lte: hoy }, fechaFin: { gt: hoy } },
      _count: { _all: true },
    }),
    prismaBase.venta.groupBy({ by: ["empresaId"], where: { ...enIds, activo: true, fecha: { gte: mes } }, _sum: { total: true }, _count: { _all: true } }),
    prismaBase.venta.groupBy({ by: ["empresaId"], where: { ...enIds, activo: true, fecha: { gte: hoy } }, _sum: { total: true } }),
    prismaBase.asistencia.groupBy({ by: ["empresaId"], where: { ...enIds, fechaHoraIngreso: { gte: hoy } }, _count: { _all: true } }),
    prismaBase.usuario.groupBy({ by: ["empresaId"], where: { ...enIds, activo: true }, _count: { _all: true } }),
    prismaBase.solicitudMembresia.groupBy({ by: ["empresaId"], where: { ...enIds, estado: "PENDIENTE" }, _count: { _all: true } }),
    prismaBase.solicitudProducto.groupBy({ by: ["empresaId"], where: { ...enIds, estado: "PENDIENTE" }, _count: { _all: true } }),
    prismaBase.venta.groupBy({ by: ["empresaId"], where: enIds, _max: { fecha: true } }),
  ]);
  const de = <T extends { empresaId: number }>(rows: T[], id: number) => rows.find((r) => r.empresaId === id);
  const out = new Map<number, MetricasEmpresa>();
  for (const id of ids) {
    out.set(id, {
      sociosActivos: de(socios, id)?._count._all ?? 0,
      suscripcionesVigentes: de(susc, id)?._count._all ?? 0,
      ingresosHoy: round2(num(de(ventasHoy, id)?._sum.total)),
      ingresosMes: round2(num(de(ventasMes, id)?._sum.total)),
      ventasMes: de(ventasMes, id)?._count._all ?? 0,
      asistenciasHoy: de(asist, id)?._count._all ?? 0,
      usuariosActivos: de(usuarios, id)?._count._all ?? 0,
      solicitudesPendientes: (de(solM, id)?._count._all ?? 0) + (de(solP, id)?._count._all ?? 0),
      ultimaVenta: de(ultima, id)?._max.fecha ?? null,
    });
  }
  return out;
}

const SELECT_RESUMEN = {
  id: true,
  slug: true,
  nombre: true,
  ruc: true,
  logoUrl: true,
  activo: true,
  fechaCreacion: true,
  plan: { select: { codigo: true, nombre: true, maxSocios: true, maxUsuarios: true } },
  configuracion: { select: { logoUrl: true } },
} as const;

/**
 * Logo de la empresa. El gimnasio lo cambia en «Catálogo web» (configuracion_web) y el panel en
 * «Apariencia» (empresas); ambos se sincronizan, y si difieren manda el del catálogo (el más reciente
 * que ve el gimnasio).
 */
const logoDe = (e: { logoUrl: string | null; configuracion: { logoUrl: string | null } | null }) =>
  e.configuracion?.logoUrl ?? e.logoUrl ?? null;

/** Último motivo de suspensión de cada empresa indicada (desde el historial). */
async function motivosSuspension(ids: number[]) {
  if (!ids.length) return new Map<number, string | null>();
  const filas = await prismaBase.empresaEstadoHistorial.findMany({
    where: { empresaId: { in: ids }, activo: false },
    orderBy: { fecha: "desc" },
    distinct: ["empresaId"],
    select: { empresaId: true, motivo: true },
  });
  return new Map(filas.map((f) => [f.empresaId, f.motivo]));
}

// ───────────────────────────── Consultas ─────────────────────────────

export async function listarEmpresas() {
  const empresas = await prismaBase.empresa.findMany({ select: SELECT_RESUMEN, orderBy: { nombre: "asc" } });
  const ids = empresas.map((e) => e.id);
  const [m, motivos, modulos] = await Promise.all([
    metricas(ids),
    motivosSuspension(empresas.filter((e) => !e.activo).map((e) => e.id)),
    Promise.all(ids.map((id) => modulosDeEmpresa(id))),
  ]);
  return empresas.map(({ plan, configuracion, ...e }, i) => ({
    ...e,
    logoUrl: logoDe({ logoUrl: e.logoUrl, configuracion }),
    plan: plan.codigo,
    planNombre: plan.nombre,
    /** Límites del plan (null = ilimitado); el uso está en metricas.sociosActivos / usuariosActivos */
    limites: { maxSocios: plan.maxSocios, maxUsuarios: plan.maxUsuarios },
    motivoSuspension: e.activo ? null : (motivos.get(e.id) ?? null),
    /** Módulos opcionales activos (plan + ajustes de la empresa) */
    modulos: modulos[i],
    metricas: m.get(e.id)!,
  }));
}

/** Resumen global de la plataforma + ingresos diarios de los últimos 30 días. */
export async function resumenPlataforma() {
  const empresas = await listarEmpresas();
  const desde = addDays(today(), -29);
  const ventas = await prismaBase.venta.findMany({
    where: { activo: true, fecha: { gte: desde }, empresa: { activo: true } },
    select: { fecha: true, total: true },
  });
  const porDia = new Map<string, number>();
  for (let i = 0; i < 30; i++) porDia.set(addDays(desde, i).toISOString().slice(0, 10), 0);
  for (const v of ventas) {
    const k = v.fecha.toISOString().slice(0, 10);
    if (porDia.has(k)) porDia.set(k, round2(porDia.get(k)! + num(v.total)));
  }
  const activas = empresas.filter((e) => e.activo);
  const sum = (f: (m: MetricasEmpresa) => number) => round2(activas.reduce((a, e) => a + f(e.metricas), 0));
  return {
    totales: {
      empresas: empresas.length,
      empresasActivas: activas.length,
      empresasSuspendidas: empresas.length - activas.length,
      sociosActivos: sum((m) => m.sociosActivos),
      suscripcionesVigentes: sum((m) => m.suscripcionesVigentes),
      ingresosHoy: sum((m) => m.ingresosHoy),
      ingresosMes: sum((m) => m.ingresosMes),
      asistenciasHoy: sum((m) => m.asistenciasHoy),
      solicitudesPendientes: sum((m) => m.solicitudesPendientes),
    },
    ingresosDiarios: [...porDia].map(([fecha, total]) => ({ fecha, total })),
    empresas,
  };
}

/**
 * URL pública de Gym Manager: APP_URL; en Vercel, si falta, el dominio de producción del proyecto
 * (variable de sistema VERCEL_PROJECT_PRODUCTION_URL); en desarrollo, localhost.
 */
function urlApp(ruta: string) {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  const base = (process.env.APP_URL || (vercel ? `https://${vercel}` : "http://localhost:3000")).replace(/\/+$/, "");
  return `${base}${ruta}`;
}

/** Últimos 4 caracteres de una credencial, para reconocerla sin exponerla ("••••-mqf"). */
const pista = (secreto: string | null | undefined) => (secreto ? `••••${secreto.slice(-4)}` : null);

/** Vencimiento (exp) de un token JWT, sin validarlo. null si no es JWT o no tiene exp. */
function venceJwt(token: string | null | undefined): string | null {
  const payload = token?.split(".")[1];
  if (!payload) return null;
  try {
    const { exp } = JSON.parse(Buffer.from(payload, "base64url").toString()) as { exp?: unknown };
    return typeof exp === "number" ? new Date(exp * 1000).toISOString() : null;
  } catch {
    return null;
  }
}

export async function detalleEmpresa(id: number) {
  const e = await prismaBase.empresa.findUnique({
    where: { id },
    include: {
      plan: {
        select: { codigo: true, nombre: true, maxSocios: true, maxUsuarios: true, modulos: { select: { moduloCodigo: true } } },
      },
      modulos: true,
      integraciones: true,
      apariencia: { select: { colorPrimario: true, tipografia: true } },
      configuracion: { select: { logoUrl: true } },
      historialEstado: { orderBy: { fecha: "desc" }, take: 20, select: { id: true, activo: true, motivo: true, usuario: true, fecha: true } },
    },
  });
  if (!e) return null;
  const [m, usuarios] = await Promise.all([
    metricas([id]),
    prismaBase.usuario.findMany({
      where: { empresaId: id },
      orderBy: { username: "asc" },
      select: { id: true, username: true, activo: true, pinAdmin: true, fechaCreacion: true, rol: { select: { nombre: true } } },
    }),
  ]);
  const { plan, integraciones, apariencia, configuracion, historialEstado, modulos: ajustes, ...datos } = e;
  // Estado de cada módulo: lo que incluye el plan y el ajuste propio de la empresa (si hay)
  const modulos = MODULOS.map((mod) => {
    const incluidoEnPlan = plan.modulos.some((pm) => pm.moduloCodigo === mod.codigo);
    const ajuste = ajustes.find((a) => a.moduloCodigo === mod.codigo);
    return {
      codigo: mod.codigo,
      nombre: mod.nombre,
      descripcion: mod.descripcion,
      incluidoEnPlan,
      ajuste: ajuste ? ajuste.activo : null,
      motivo: ajuste?.motivo ?? null,
      activo: ajuste ? ajuste.activo : incluidoEnPlan,
    };
  });
  const ultimaSuspension = historialEstado.find((h) => !h.activo);
  return {
    ...datos,
    logoUrl: logoDe({ logoUrl: datos.logoUrl, configuracion }),
    plan: plan.codigo,
    planNombre: plan.nombre,
    limites: { maxSocios: plan.maxSocios, maxUsuarios: plan.maxUsuarios },
    motivoSuspension: e.activo ? null : (ultimaSuspension?.motivo ?? null),
    // Integraciones: las credenciales nunca salen de la app, solo si están configuradas
    mailFromName: integraciones?.mailFromName ?? null,
    facturacionRuc: integraciones?.facturacionRuc ?? null,
    facturacionApiKeyConfigurada: !!integraciones?.facturacionApiKey,
    consultaApiTokenConfigurado: !!integraciones?.consultaApiToken,
    // Solo una pista (últimos 4) y el vencimiento del token: el secreto nunca sale de la app
    facturacionApiKeyPista: pista(integraciones?.facturacionApiKey),
    consultaApiTokenPista: pista(integraciones?.consultaApiToken),
    consultaApiTokenVence: venceJwt(integraciones?.consultaApiToken),
    apariencia: { colorPrimario: apariencia?.colorPrimario ?? null, tipografia: apariencia?.tipografia ?? null },
    modulos,
    historialEstado,
    metricas: m.get(id)!,
    usuarios: usuarios.map((u) => ({
      id: u.id,
      username: u.username,
      rol: u.rol.nombre,
      activo: u.activo,
      tienePin: !!u.pinAdmin,
      fechaCreacion: u.fechaCreacion,
    })),
    urls: { login: urlApp(`/login?empresa=${e.slug}`), catalogo: urlApp(`/catalogo/${e.slug}`) },
  };
}

// ───────────────────────────── Escritura ─────────────────────────────

/** Id de un plan activo por su código, con error de validación legible. */
async function planId(codigo: string | undefined) {
  try {
    return await planIdPorCodigo(prismaBase, codigo ?? PLAN_POR_DEFECTO);
  } catch {
    fail(`El plan "${codigo}" no existe o está inactivo.`);
  }
}

export async function crearEmpresa(input: unknown, usuario: string) {
  const d = crearEmpresaSchema.parse(input);
  if (await prismaBase.empresa.findUnique({ where: { slug: d.slug } })) fail(`El código "${d.slug}" ya está en uso.`);
  await sincronizarPermisos(prismaBase);
  await sincronizarPlanes(prismaBase);
  const plan = await planId(d.plan);

  const empresa = await prismaBase.$transaction(async (tx) => {
    const e = await tx.empresa.create({
      data: {
        slug: d.slug,
        nombre: d.nombre,
        razonSocial: d.razonSocial,
        ruc: d.ruc ?? null,
        direccion: d.direccion,
        telefono: d.telefono ?? null,
        email: d.email ?? null,
        logoUrl: d.logoUrl,
        planId: plan,
        fechaCreacion: ahoraUtc(),
        integraciones: { create: { mailFromName: d.mailFromName } },
        historialEstado: { create: { activo: true, motivo: "Alta de la empresa", usuario: usuario.slice(0, 100), fecha: ahoraUtc() } },
      },
    });
    await inicializarEmpresa(tx, e.id, usuario);
    await crearAdministrador(tx, e.id, { ...d.admin, creadoPor: usuario });
    return e;
  });
  // El logo se subió antes de que existiera la empresa (carpeta plataforma/): se mueve a su carpeta
  const logo = await reubicarEnEmpresa(d.logoUrl, empresa.id);
  if (logo !== (d.logoUrl ?? null)) await prismaBase.empresa.update({ where: { id: empresa.id }, data: { logoUrl: logo } });
  return detalleEmpresa(empresa.id);
}

export async function actualizarEmpresa(id: number, input: unknown, usuario: string) {
  const d = actualizarEmpresaSchema.parse(input);
  const actual = await prismaBase.empresa.findUnique({ where: { id }, select: { id: true, activo: true, slug: true } });
  if (!actual) fail("Empresa no encontrada.");
  if (d.slug && d.slug !== actual.slug) {
    const otra = await prismaBase.empresa.findUnique({ where: { slug: d.slug }, select: { nombre: true } });
    if (otra) fail(`El código "${d.slug}" ya lo usa la empresa ${otra.nombre}.`);
  }

  const {
    plan,
    mailFromName,
    facturacionRuc,
    facturacionApiKey,
    consultaApiToken,
    motivoSuspension,
    activo,
    colorPrimario,
    tipografia,
    modulos,
    ...datos
  } = d;
  // Tablas de la plataforma: hora real (UTC), el panel la muestra en la hora del navegador
  const ahora = ahoraUtc();
  const cambiaEstado = activo !== undefined && activo !== actual.activo;
  if (cambiaEstado && activo === false && !motivoSuspension) fail("Indica el motivo de la suspensión.");

  // Integraciones: solo los campos enviados. Credenciales: "" o null las borra.
  const integraciones: {
    mailFromName?: string | null;
    facturacionRuc?: string | null;
    facturacionApiKey?: string | null;
    consultaApiToken?: string | null;
  } = {};
  if (mailFromName !== undefined) integraciones.mailFromName = mailFromName;
  if (facturacionRuc !== undefined) integraciones.facturacionRuc = facturacionRuc;
  if (facturacionApiKey !== undefined) integraciones.facturacionApiKey = facturacionApiKey || null;
  if (consultaApiToken !== undefined) integraciones.consultaApiToken = consultaApiToken || null;

  const nuevoPlan = plan !== undefined ? await planId(plan) : undefined;
  // Un logo subido desde el panel se guarda en la carpeta de la empresa
  if (datos.logoUrl) datos.logoUrl = await reubicarEnEmpresa(datos.logoUrl, id);

  await prismaBase.$transaction(async (tx) => {
    await tx.empresa.update({
      where: { id },
      data: {
        ...datos,
        ...(nuevoPlan !== undefined ? { planId: nuevoPlan } : {}),
        ...(cambiaEstado ? { activo } : {}),
        fechaModificacion: ahora,
      },
    });
    // Mismo logo en el catálogo y el panel del gimnasio (configuracion_web)
    if (datos.logoUrl !== undefined) {
      await tx.configuracionWeb.updateMany({ where: { empresaId: id }, data: { logoUrl: datos.logoUrl } });
    }
    if (colorPrimario !== undefined || tipografia !== undefined) {
      const apariencia = {
        ...(colorPrimario !== undefined ? { colorPrimario: colorPrimario?.toLowerCase() ?? null } : {}),
        ...(tipografia !== undefined ? { tipografia } : {}),
        fechaModificacion: ahora,
      };
      await tx.empresaApariencia.upsert({ where: { empresaId: id }, update: apariencia, create: { empresaId: id, ...apariencia } });
    }
    for (const m of modulos ?? []) {
      const clave = { empresaId_moduloCodigo: { empresaId: id, moduloCodigo: m.codigo } };
      if (m.activo === null) {
        await tx.empresaModulo.deleteMany({ where: { empresaId: id, moduloCodigo: m.codigo } });
      } else {
        const ajuste = { activo: m.activo, motivo: m.motivo ?? null, usuario: usuario.slice(0, 100), fechaModificacion: ahora };
        await tx.empresaModulo.upsert({ where: clave, update: ajuste, create: { empresaId: id, moduloCodigo: m.codigo, ...ajuste } });
      }
    }
    if (Object.keys(integraciones).length) {
      await tx.empresaIntegraciones.upsert({
        where: { empresaId: id },
        update: { ...integraciones, fechaModificacion: ahora },
        create: { empresaId: id, ...integraciones, fechaModificacion: ahora },
      });
    }
    if (cambiaEstado) {
      await tx.empresaEstadoHistorial.create({
        data: {
          empresaId: id,
          activo: activo!,
          motivo: activo ? (motivoSuspension ?? "Reactivación") : motivoSuspension,
          usuario: usuario.slice(0, 100),
          fecha: ahora,
        },
      });
    }
  });
  return detalleEmpresa(id);
}

/**
 * Elimina definitivamente una empresa y TODOS sus datos (socios, ventas, caja, productos, usuarios…)
 * y sus archivos. Pensado para corregir altas por error: exige escribir el código de la empresa.
 * El orden respeta las claves foráneas (primero los hijos).
 */
export async function eliminarEmpresa(id: number, input: unknown, usuario: string) {
  const { confirmacion } = z.object({ confirmacion: z.string().trim() }).parse(input ?? {});
  const empresa = await prismaBase.empresa.findUnique({ where: { id }, select: { id: true, slug: true, nombre: true } });
  if (!empresa) fail("Empresa no encontrada.");
  if (confirmacion !== empresa.slug) fail(`Para confirmar escribe el código de la empresa: ${empresa.slug}`);

  const w = { where: { empresaId: id } };
  await prismaBase.$transaction(
    async (tx) => {
      await tx.logAnulacion.deleteMany(w);
      await tx.movimientoCaja.deleteMany(w);
      await tx.movimientoInventario.deleteMany(w);
      await tx.pago.deleteMany(w);
      await tx.congelamiento.deleteMany(w);
      await tx.asistencia.deleteMany(w);
      await tx.solicitudProducto.deleteMany(w); // + detalles (cascade)
      await tx.solicitudMembresia.deleteMany(w);
      await tx.venta.deleteMany(w); // + detalles y pagos de venta (cascade)
      await tx.sesionCaja.deleteMany(w);
      await tx.suscripcion.deleteMany(w);
      await tx.producto.deleteMany(w);
      await tx.categoriaProducto.deleteMany(w);
      await tx.membresia.deleteMany(w);
      await tx.socio.deleteMany(w);
      await tx.usuario.deleteMany(w);
      await tx.rol.deleteMany(w); // + permisos del rol (cascade)
      await tx.configuracionWeb.deleteMany(w);
      await tx.sliderWeb.deleteMany(w);
      await tx.cierreCajaLegacy.deleteMany(w);
      await tx.egresoLegacy.deleteMany(w);
      await tx.empresa.delete({ where: { id } }); // + integraciones, apariencia e historial (cascade)
    },
    { timeout: 120_000, maxWait: 10_000 },
  );

  // Archivos (logos, productos, comprobantes): si falla no revierte el borrado, solo se registra
  let archivos = 0;
  try {
    archivos = await borrarCarpeta(carpetaEmpresa(id));
  } catch (e) {
    console.error(`[plataforma] no se pudieron borrar los archivos de la empresa ${id}`, e);
  }
  console.info(`[plataforma] empresa ${empresa.slug} (#${id}) eliminada por ${usuario}; ${archivos} archivos borrados`);
  return { id, slug: empresa.slug, nombre: empresa.nombre, archivos };
}

export async function crearUsuarioAdmin(empresaId: number, input: unknown, usuario: string) {
  const d = usuarioPlataformaSchema.parse(input);
  if (!(await prismaBase.empresa.findUnique({ where: { id: empresaId } }))) fail("Empresa no encontrada.");
  // Único dentro del gimnasio (se ingresa como usuario@gimnasio)
  const existe = await prismaBase.usuario.findUnique({ where: { empresaId_username: { empresaId, username: d.username } } });
  if (existe) fail("Ya existe un usuario con ese nombre en esta empresa.");
  await verificarLimite("usuarios", { empresaId });
  await inicializarEmpresa(prismaBase, empresaId, usuario); // garantiza que exista el rol ADMINISTRADOR
  return crearAdministrador(prismaBase, empresaId, { ...d, creadoPor: usuario });
}

export async function actualizarUsuario(empresaId: number, usuarioId: number, input: unknown, usuario: string) {
  const d = actualizarUsuarioSchema.parse(input);
  const u = await prismaBase.usuario.findFirst({ where: { id: usuarioId, empresaId }, include: { rol: true } });
  if (!u) fail("Usuario no encontrado.");
  if (d.activo === false && u.activo && u.rol.nombre === ROL_ADMIN) {
    const otros = await prismaBase.usuario.count({ where: { empresaId, activo: true, id: { not: u.id }, rol: { nombre: ROL_ADMIN } } });
    if (otros === 0) fail("No se puede desactivar al último administrador activo de la empresa.");
  }
  if (d.activo === true && !u.activo) await verificarLimite("usuarios", { empresaId });
  await prismaBase.usuario.update({
    where: { id: u.id },
    data: {
      ...(d.password ? { password: await bcrypt.hash(d.password, 10) } : {}),
      ...(d.pin ? { pinAdmin: await bcrypt.hash(d.pin, 10) } : {}),
      ...(d.activo !== undefined ? { activo: d.activo } : {}),
      modificadoPor: usuario.slice(0, 50),
      fechaModificacion: nowLocal(),
    },
  });
  return { ok: true };
}

// ───────────────────────────── Acceso directo (SSO) ─────────────────────────────

const AUDIENCIA_SSO = "gym-sso";
const usados = new Map<string, number>(); // jti → expiración (evita reutilizar el enlace)

function claveSso() {
  return new TextEncoder().encode(process.env.AUTH_SECRET ?? "");
}

/** Genera un enlace de un solo uso (60 s) para entrar a la empresa como administrador de plataforma. */
export async function generarAcceso(empresaId: number, usuario: string) {
  const e = await prismaBase.empresa.findUnique({ where: { id: empresaId }, select: { id: true, activo: true } });
  if (!e) fail("Empresa no encontrada.");
  if (!e.activo) fail("La empresa está suspendida: reactívala para poder ingresar.");
  const token = await new SignJWT({ empresaId: e.id, usuario })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(AUDIENCIA_SSO)
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime("60s")
    .sign(claveSso());
  return { url: urlApp(`/api/auth/plataforma?token=${encodeURIComponent(token)}`), expiraEn: 60 };
}

/** Valida y consume un token de acceso directo. */
export async function consumirAcceso(token: string) {
  const ahora = Date.now();
  for (const [k, exp] of usados) if (exp < ahora) usados.delete(k);
  try {
    const { payload } = await jwtVerify(token, claveSso(), { audience: AUDIENCIA_SSO, algorithms: ["HS256"] });
    const jti = String(payload.jti ?? "");
    if (!jti || usados.has(jti)) return null;
    usados.set(jti, (payload.exp ?? 0) * 1000);
    const empresaId = Number(payload.empresaId);
    const e = await prismaBase.empresa.findUnique({ where: { id: empresaId }, select: { activo: true } });
    if (!e?.activo) return null;
    return { empresaId, usuario: String(payload.usuario ?? "plataforma") };
  } catch {
    return null;
  }
}
