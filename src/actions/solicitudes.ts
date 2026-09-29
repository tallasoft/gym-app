"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { run } from "@/lib/action";
import {
  aprobarSolicitudMembresia,
  aprobarSolicitudProducto,
  entregarSolicitudProducto,
  rechazarSolicitudMembresia,
  rechazarSolicitudProducto,
} from "@/server/solicitudes";

const idSchema = z.number().int().positive("Solicitud inválida");

function revalidar() {
  revalidatePath("/solicitudes");
  revalidatePath("/");
}

export async function aprobarMembresia(id: number) {
  return run(async () => {
    const user = await requireUser("solicitudes:aprobar");
    await aprobarSolicitudMembresia(idSchema.parse(id), user.username);
    revalidar();
    revalidatePath("/socios");
    revalidatePath("/suscripciones");
    revalidatePath("/caja");
  });
}

export async function rechazarMembresia(id: number) {
  return run(async () => {
    await requireUser("solicitudes:aprobar");
    await rechazarSolicitudMembresia(idSchema.parse(id));
    revalidar();
  });
}

export async function aprobarProducto(id: number) {
  return run(async () => {
    const user = await requireUser("solicitudes:aprobar");
    await aprobarSolicitudProducto(idSchema.parse(id), user.username);
    revalidar();
    revalidatePath("/ventas");
    revalidatePath("/caja");
  });
}

export async function rechazarProducto(id: number) {
  return run(async () => {
    await requireUser("solicitudes:aprobar");
    await rechazarSolicitudProducto(idSchema.parse(id));
    revalidar();
    revalidatePath("/productos");
  });
}

export async function entregarProducto(id: number) {
  return run(async () => {
    await requireUser("solicitudes:aprobar");
    await entregarSolicitudProducto(idSchema.parse(id));
    revalidar();
  });
}
