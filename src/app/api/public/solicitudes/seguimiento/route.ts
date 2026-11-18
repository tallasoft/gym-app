import { prisma } from "@/lib/prisma";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { conEmpresaPublica } from "@/server/publico";
import { empresaActual } from "@/lib/tenant";
import { soloNumeros } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Enmascara un nombre personal para privacidad: "JUAN CARLOS PEREZ GOMEZ" -> "J*** C*** P*** G***" */
function enmascararNombre(nombre: string | null | undefined): string | null {
  if (!nombre?.trim()) return null;
  return nombre
    .trim()
    .split(/\s+/)
    .map((palabra) => (palabra.length <= 1 ? palabra : palabra[0] + "***"))
    .join(" ");
}

/** Enmascara el número de operación bancario para evitar phishing: "12345678" -> "******5678" */
function enmascararOperacion(op: string | null | undefined): string | null {
  if (!op) return null;
  const clean = op.trim();
  if (clean.length <= 4) return "****";
  return "*".repeat(clean.length - 4) + clean.slice(-4);
}

export type ItemSeguimiento = {
  nombre: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
  imagenUrl: string | null;
};

export type PedidoSeguimiento = {
  id: number;
  codigo: string;
  tipo: "PRODUCTOS" | "MEMBRESIA";
  tipoLabel: string;
  estado: "PENDIENTE" | "APROBADA" | "RECHAZADA" | "ENTREGADO";
  fechaSolicitud: string;
  total: number;
  numeroOperacion: string | null;
  clienteNombre: string;
  items: ItemSeguimiento[];
  planNombre?: string;
  duracionDias?: number;
};

export type RespuestaSeguimiento = {
  dni: string;
  nombreCompleto: string | null;
  socioActivo: {
    plan: string;
    fechaInicio: string;
    fechaFin: string;
    diasRestantes: number;
  } | null;
  pedidos: PedidoSeguimiento[];
};

export async function GET(req: Request) {
  const url = new URL(req.url);
  const rawDni = url.searchParams.get("dni") ?? "";
  const dni = soloNumeros(rawDni);

  if (!dni || dni.length < 8 || dni.length > 15) {
    return Response.json(
      { error: "Ingresa un número de DNI válido (mínimo 8 dígitos)." },
      { status: 400 },
    );
  }

  // Rate limiting por IP: máximo 25 consultas por minuto
  if (!rateLimit(`seguimiento:${clientIp(req.headers)}`)) {
    return Response.json(
      { error: "Demasiadas consultas de seguimiento. Espera un momento e intenta nuevamente." },
      { status: 429 },
    );
  }

  return conEmpresaPublica(req, async () => {
    const empresaId = await empresaActual();

    // 1. Consultar solicitudes de productos
    const solicitudesProd = await prisma.solicitudProducto.findMany({
      where: {
        empresaId,
        dni,
      },
      include: {
        items: {
          include: {
            producto: {
              select: {
                nombre: true,
                imagenUrl: true,
              },
            },
          },
        },
      },
      orderBy: { fechaSolicitud: "desc" },
      take: 20,
    });

    // 2. Consultar solicitudes de membresía
    const solicitudesMem = await prisma.solicitudMembresia.findMany({
      where: {
        empresaId,
        dni,
      },
      include: {
        membresia: {
          select: {
            id: true,
            nombre: true,
            precio: true,
            duracionDias: true,
          },
        },
      },
      orderBy: { fechaSolicitud: "desc" },
      take: 20,
    });

    // 3. Consultar si tiene suscripción activa en el gimnasio
    const socio = await prisma.socio.findFirst({
      where: { empresaId, dni },
      select: {
        nombreCompleto: true,
        suscripciones: {
          where: { activo: true },
          orderBy: { fechaFin: "desc" },
          take: 1,
          select: {
            fechaInicio: true,
            fechaFin: true,
            membresia: {
              select: { nombre: true },
            },
          },
        },
      },
    });

    // Armar lista unificada de pedidos
    const pedidos: PedidoSeguimiento[] = [];

    for (const p of solicitudesProd) {
      pedidos.push({
        id: p.id,
        codigo: `SOL-${p.id}`,
        tipo: "PRODUCTOS",
        tipoLabel: "Pedido de productos",
        estado: p.estado,
        fechaSolicitud: p.fechaSolicitud.toISOString(),
        total: Number(p.total),
        numeroOperacion: enmascararOperacion(p.numeroOperacion),
        clienteNombre: enmascararNombre(p.nombreCompleto) || "Cliente",
        items: p.items.map((i) => {
          const pu = Number(i.precioUnitario);
          return {
            nombre: i.producto.nombre,
            cantidad: i.cantidad,
            precioUnitario: pu,
            subtotal: Math.round(pu * i.cantidad * 100) / 100,
            imagenUrl: i.producto.imagenUrl,
          };
        }),
      });
    }

    for (const m of solicitudesMem) {
      const precio = Number(m.membresia.precio);
      pedidos.push({
        id: m.id,
        codigo: `SOL-${m.id}`,
        tipo: "MEMBRESIA",
        tipoLabel: "Suscripción a plan",
        estado: m.estado,
        fechaSolicitud: m.fechaSolicitud.toISOString(),
        total: precio,
        numeroOperacion: enmascararOperacion(m.numeroOperacion),
        clienteNombre: enmascararNombre(m.nombreCompleto) || "Cliente",
        planNombre: m.membresia.nombre,
        duracionDias: m.membresia.duracionDias,
        items: [
          {
            nombre: m.membresia.nombre,
            cantidad: 1,
            precioUnitario: precio,
            subtotal: precio,
            imagenUrl: null,
          },
        ],
      });
    }

    // Ordenar de más reciente a más antiguo
    pedidos.sort((a, b) => new Date(b.fechaSolicitud).getTime() - new Date(a.fechaSolicitud).getTime());

    let socioActivo: RespuestaSeguimiento["socioActivo"] = null;
    if (socio && socio.suscripciones.length > 0) {
      const m = socio.suscripciones[0];
      const ahora = new Date();
      const fin = new Date(m.fechaFin);
      const diffMs = fin.getTime() - ahora.getTime();
      const diasRestantes = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
      socioActivo = {
        plan: m.membresia.nombre,
        fechaInicio: m.fechaInicio.toISOString().split("T")[0],
        fechaFin: m.fechaFin.toISOString().split("T")[0],
        diasRestantes,
      };
    }

    // Determinar nombre del cliente más reciente (enmascarado para privacidad)
    const nombreCliente = enmascararNombre(
      socio?.nombreCompleto || pedidos[0]?.clienteNombre || null,
    );

    const respuesta: RespuestaSeguimiento = {
      dni,
      nombreCompleto: nombreCliente,
      socioActivo,
      pedidos,
    };

    return Response.json(respuesta);
  });
}
