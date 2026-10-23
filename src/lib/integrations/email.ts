import "server-only";
import nodemailer from "nodemailer";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/utils";
import { remitenteCorreo } from "@/server/empresa";
import { empresaActualOpcional } from "@/lib/tenant";
import { tieneModulo } from "@/server/modulos";

/** Marcador del nombre del gimnasio en las plantillas; se reemplaza al enviar. */
const GYM = "__GYM__";

let transporter: nodemailer.Transporter | null = null;

function getTransporter() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER) return null;
  transporter ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  return transporter;
}

/** Envía un correo y devuelve la promesa para que el llamador pueda hacer await. */
export async function sendMail(to: string | null | undefined, subject: string, html: string) {
  const t = getTransporter();
  if (!t || !to) return;
  // Solo gimnasios con el módulo de correos automáticos en su plan
  const empresaId = await empresaActualOpcional();
  if (empresaId && !(await tieneModulo("CORREOS", empresaId))) return;
  try {
    const gym = await remitenteCorreo();
    const info = await t.sendMail({
      from: `"${gym}" <${process.env.MAIL_FROM}>`,
      to,
      subject,
      html: html.replaceAll(GYM.toUpperCase(), gym.toUpperCase()).replaceAll(GYM, gym),
    });
    console.log(`[email] Enviado a ${to} — MessageID: ${info.messageId}`);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    console.warn("[email] No se pudo enviar correo:", msg);
  }
}

function layout(title: string, body: string) {
  return `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:Segoe UI,Arial,sans-serif;color:#18181b">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:24px 0"><tr><td align="center">
  <table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e4e4e7">
    <tr><td style="background:#064e3b;padding:24px 32px;color:#fff">
      <div style="font-size:12px;letter-spacing:2px;opacity:.8">${GYM.toUpperCase()}</div>
      <div style="font-size:20px;font-weight:600;margin-top:4px">${title}</div>
    </td></tr>
    <tr><td style="padding:28px 32px;font-size:14px;line-height:1.6">${body}</td></tr>
    <tr><td style="padding:16px 32px;background:#fafafa;font-size:12px;color:#71717a">Este es un mensaje automático, por favor no respondas a este correo.</td></tr>
  </table></td></tr></table></body></html>`;
}

function rows(items: [string, string][]) {
  return `<table width="100%" cellpadding="8" cellspacing="0" style="border:1px solid #e4e4e7;border-radius:8px;margin:16px 0">${items
    .map(
      ([k, v]) =>
        `<tr><td style="color:#71717a;border-bottom:1px solid #f4f4f5">${k}</td><td style="text-align:right;font-weight:600;border-bottom:1px solid #f4f4f5">${v}</td></tr>`,
    )
    .join("")}</table>`;
}

type SuscripcionMail = {
  fechaInicio: Date;
  fechaFin: Date;
  socio: { nombreCompleto: string; dni: string; email: string | null };
  membresia: { nombre: string; duracionDias: number; precio: number };
};

export async function mailConfirmacionPlan(s: SuscripcionMail, numeroOperacion?: string | null) {
  const items: [string, string][] = [
    ["Plan", s.membresia.nombre],
    ["Duración", `${s.membresia.duracionDias} días`],
    ["Precio", formatMoney(s.membresia.precio)],
    ["Inicio", formatDate(s.fechaInicio)],
    ["Vencimiento", formatDate(s.fechaFin)],
    ["DNI", s.socio.dni],
  ];
  if (numeroOperacion) items.push(["N° de operación", numeroOperacion]);
  await sendMail(
    s.socio.email,
    `Confirmación de membresía — ${s.membresia.nombre}`,
    layout(
      "¡Tu membresía está activa!",
      `<p>Hola <b>${s.socio.nombreCompleto}</b>,</p><p>Registramos tu plan correctamente. Estos son los detalles:</p>${rows(items)}<p>Presenta tu DNI en recepción para ingresar. ¡Te esperamos!</p>`,
    ),
  );
}

export async function mailAlertaVencimiento(s: SuscripcionMail) {
  await sendMail(
    s.socio.email,
    "Tu membresía está por vencer",
    layout(
      "Tu membresía vence pronto",
      `<p>Hola <b>${s.socio.nombreCompleto}</b>,</p><p>Te recordamos que tu plan <b>${s.membresia.nombre}</b> vence el <b>${formatDate(
        s.fechaFin,
      )}</b>.</p><p>Renueva en recepción o desde nuestro catálogo online para no perder tu continuidad.</p>`,
    ),
  );
}

export async function mailPedidoListo(p: {
  id: number;
  nombreCompleto: string;
  email: string | null;
  total: number;
  items: { cantidad: number; precioUnitario: number; producto: { nombre: string } }[];
}) {
  const detalle = p.items.map(
    (i) => [`${i.cantidad} × ${i.producto.nombre}`, formatMoney(i.cantidad * i.precioUnitario)] as [string, string],
  );
  await sendMail(
    p.email,
    `Tu pedido SOL-${p.id} está listo para recoger`,
    layout(
      "¡Tu pedido fue aprobado!",
      `<p>Hola <b>${p.nombreCompleto}</b>,</p><p>Tu pago fue verificado. Acércate a recepción con este código:</p>
      <div style="font-size:28px;font-weight:700;letter-spacing:3px;text-align:center;padding:16px;background:#ecfdf5;color:#065f46;border-radius:8px">SOL-${p.id}</div>
      ${rows([...detalle, ["Total", formatMoney(p.total)]])}`,
    ),
  );
}

/**
 * Se envía en el momento en que el cliente envía el formulario de compra de membresía.
 * Le confirma que recibimos su solicitud y le da el código SOL-XXX para hacer seguimiento.
 */
export async function mailSolicitudMembresiaRecibida(p: {
  id: number;
  nombreCompleto: string;
  email: string;
  nombrePlan: string;
  duracionDias: number;
  precio: number;
  numeroOperacion: string;
}) {
  await sendMail(
    p.email,
    `Solicitud de membresía recibida — ${p.nombrePlan}`,
    layout(
      "Recibimos tu solicitud de membresía",
      `<p>Hola <b>${p.nombreCompleto}</b>,</p>
      <p>Tu solicitud fue registrada correctamente. Estamos validando tu pago y te confirmaremos la activación de tu membresía por este correo.</p>
      ${rows([
        ["Plan", p.nombrePlan],
        ["Duración", `${p.duracionDias} días`],
        ["Precio", formatMoney(p.precio)],
        ["N° de operación", p.numeroOperacion],
      ])}
      <p style="color:#71717a;font-size:13px">Una vez aprobado recibirás otro correo confirmando que tu membresía está activa. Puedes presentarte en recepción mostrando tu DNI.</p>`,
    ),
  );
}

/**
 * Se envía en el momento en que el cliente envía el pedido de productos.
 * Le confirma que recibimos su pedido y le da el código SOL-XXX para recoger en recepción.
 */
export async function mailSolicitudProductoRecibida(p: {
  id: number;
  nombreCompleto: string;
  email: string;
  total: number;
  numeroOperacion: string;
  items: { cantidad: number; precioUnitario: number; nombre: string }[];
}) {
  const codigo = `SOL-${p.id}`;
  const detalle = p.items.map((i) => [`${i.cantidad} × ${i.nombre}`, formatMoney(i.cantidad * i.precioUnitario)] as [string, string]);
  await sendMail(
    p.email,
    `Pedido recibido — ${codigo}`,
    layout(
      "Recibimos tu pedido",
      `<p>Hola <b>${p.nombreCompleto}</b>,</p>
      <p>Tu pedido fue registrado. Validaremos tu pago y separaremos los productos. Guarda este código para recogerlos en recepción:</p>
      <div style="font-size:28px;font-weight:700;letter-spacing:3px;text-align:center;padding:16px;background:#ecfdf5;color:#065f46;border-radius:8px">${codigo}</div>
      ${rows([...detalle, ["Total", formatMoney(p.total)], ["N° de operación", p.numeroOperacion]])}
      <p style="color:#71717a;font-size:13px">Cuando tu pago sea verificado recibirás otro correo avisándote que el pedido está listo para recoger.</p>`,
    ),
  );
}

export async function mailSolicitudMembresiaRechazada(p: { nombreCompleto: string; email: string; nombrePlan: string }) {
  await sendMail(
    p.email,
    `Solicitud de membresía rechazada — ${p.nombrePlan}`,
    layout(
      "Hubo un problema con tu solicitud",
      `<p>Hola <b>${p.nombreCompleto}</b>,</p>
      <p>Lamentamos informarte que tu solicitud para el plan <b>${p.nombrePlan}</b> no pudo ser procesada o el pago no pudo ser verificado.</p>
      <p>Si crees que esto es un error o necesitas ayuda, por favor contáctanos o acércate a recepción.</p>`,
    ),
  );
}

export async function mailSolicitudProductoRechazada(p: { id: number; nombreCompleto: string; email: string }) {
  await sendMail(
    p.email,
    `Pedido rechazado — SOL-${p.id}`,
    layout(
      "Hubo un problema con tu pedido",
      `<p>Hola <b>${p.nombreCompleto}</b>,</p>
      <p>Lamentamos informarte que tu pedido <b>SOL-${p.id}</b> ha sido cancelado porque no pudimos verificar el pago o hubo un problema con la solicitud.</p>
      <p>Si crees que esto es un error o necesitas ayuda, por favor contáctanos o acércate a recepción.</p>`,
    ),
  );
}
