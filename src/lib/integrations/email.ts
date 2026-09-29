import "server-only";
import nodemailer from "nodemailer";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/utils";

const GYM = process.env.MAIL_FROM_NAME ?? "The Jungle Gym";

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

/** Envía un correo sin bloquear ni romper el flujo principal si falla. */
export function sendMail(to: string | null | undefined, subject: string, html: string) {
  const t = getTransporter();
  if (!t || !to) return;
  t.sendMail({ from: `"${GYM}" <${process.env.MAIL_FROM}>`, to, subject, html }).catch((e) =>
    console.warn("No se pudo enviar correo:", e?.message),
  );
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

export function mailConfirmacionPlan(s: SuscripcionMail, numeroOperacion?: string | null) {
  const items: [string, string][] = [
    ["Plan", s.membresia.nombre],
    ["Duración", `${s.membresia.duracionDias} días`],
    ["Precio", formatMoney(s.membresia.precio)],
    ["Inicio", formatDate(s.fechaInicio)],
    ["Vencimiento", formatDate(s.fechaFin)],
    ["DNI", s.socio.dni],
  ];
  if (numeroOperacion) items.push(["N° de operación", numeroOperacion]);
  sendMail(
    s.socio.email,
    `Confirmación de membresía — ${s.membresia.nombre}`,
    layout(
      "¡Tu membresía está activa!",
      `<p>Hola <b>${s.socio.nombreCompleto}</b>,</p><p>Registramos tu plan correctamente. Estos son los detalles:</p>${rows(items)}<p>Presenta tu DNI en recepción para ingresar. ¡Te esperamos!</p>`,
    ),
  );
}

export function mailAlertaVencimiento(s: SuscripcionMail) {
  sendMail(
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

export function mailPedidoListo(p: {
  id: number;
  nombreCompleto: string;
  email: string | null;
  total: number;
  items: { cantidad: number; precioUnitario: number; producto: { nombre: string } }[];
}) {
  const detalle = p.items.map(
    (i) => [`${i.cantidad} × ${i.producto.nombre}`, formatMoney(i.cantidad * i.precioUnitario)] as [string, string],
  );
  sendMail(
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
