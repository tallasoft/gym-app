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
const motivoSchema = z.string().trim().max(500).optional();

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

export async function rechazarMembresia(id: number, motivo?: string) {
  return run(async () => {
    await requireUser("solicitudes:aprobar");
    await rechazarSolicitudMembresia(idSchema.parse(id), motivoSchema.parse(motivo));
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

const motivoRechazoSchema = z.string().trim().min(3, "El motivo del rechazo es obligatorio (mínimo 3 caracteres).").max(500);

export async function rechazarProducto(id: number, motivo: string) {
  return run(async () => {
    await requireUser("solicitudes:aprobar");
    const parsedId = idSchema.parse(id);
    const parsedMotivo = motivoRechazoSchema.parse(motivo);
    await rechazarSolicitudProducto(parsedId, parsedMotivo);
    revalidar();
    revalidatePath("/productos");
  });
}

export async function rechazarSolicitud(input: { id: number; motivoRechazo: string }) {
  return rechazarProducto(input.id, input.motivoRechazo);
}

export async function entregarProducto(id: number) {
  return run(async () => {
    await requireUser("solicitudes:aprobar");
    await entregarSolicitudProducto(idSchema.parse(id));
    revalidar();
  });
}
