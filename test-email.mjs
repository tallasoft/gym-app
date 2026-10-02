/**
 * Script de prueba SMTP — ejecutar con:
 *   node test-email.mjs tu@correo.com
 */
import nodemailer from "nodemailer";
import { readFileSync } from "fs";

// Leer .env manualmente (sin dotenv)
const env = Object.fromEntries(
  readFileSync(".env", "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => {
      const idx = l.indexOf("=");
      return [l.slice(0, idx).trim(), l.slice(idx + 1).trim().replace(/^"|"$/g, "")];
    })
);

const TO = process.argv[2];
if (!TO) {
  console.error("❌  Pasa el correo destino como argumento: node test-email.mjs tu@correo.com");
  process.exit(1);
}

console.log("📧  Configuración detectada:");
console.log("    SMTP_HOST :", env.SMTP_HOST);
console.log("    SMTP_PORT :", env.SMTP_PORT);
console.log("    SMTP_USER :", env.SMTP_USER);
console.log("    SMTP_PASS :", env.SMTP_PASS ? "***" + env.SMTP_PASS.slice(-6) : "(vacío)");
console.log("    MAIL_FROM :", env.MAIL_FROM);
console.log("    Enviando a:", TO);
console.log("");

if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
  console.error("❌  Faltan credenciales SMTP en el .env");
  process.exit(1);
}

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: Number(env.SMTP_PORT ?? 587),
  secure: Number(env.SMTP_PORT) === 465,
  auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
});

try {
  console.log("⏳  Verificando conexión SMTP...");
  await transporter.verify();
  console.log("✅  Conexión SMTP OK\n");

  console.log("⏳  Enviando correo de prueba...");
  const info = await transporter.sendMail({
    from: `"${env.MAIL_FROM_NAME ?? "The Jungle Gym"}" <${env.MAIL_FROM}>`,
    to: TO,
    subject: "✅ Prueba SMTP — The Jungle Gym",
    html: `
      <div style="font-family:Arial,sans-serif;max-width:500px;margin:0 auto;padding:24px">
        <div style="background:#064e3b;color:#fff;padding:20px;border-radius:8px 8px 0 0">
          <b>THE JUNGLE GYM</b>
          <p style="margin:4px 0 0;font-size:20px;font-weight:600">Prueba de correo exitosa ✅</p>
        </div>
        <div style="background:#fff;border:1px solid #e4e4e7;padding:24px;border-radius:0 0 8px 8px">
          <p>Si recibes este correo, la integración con <b>Brevo SMTP</b> está funcionando correctamente.</p>
          <p>Los clientes recibirán sus códigos de solicitud <b>SOL-XXX</b> en este correo.</p>
          <div style="background:#ecfdf5;color:#065f46;font-size:24px;font-weight:700;text-align:center;padding:16px;border-radius:8px;letter-spacing:3px">SOL-TEST</div>
        </div>
      </div>
    `,
  });

  console.log("✅  Correo enviado correctamente!");
  console.log("    Message ID:", info.messageId);
} catch (err) {
  console.error("❌  Error:", err.message);
  if (err.code === "EAUTH") console.error("    → Credenciales inválidas (usuario/contraseña incorrectos)");
  if (err.code === "ECONNREFUSED") console.error("    → No se pudo conectar al servidor SMTP");
  process.exit(1);
}
