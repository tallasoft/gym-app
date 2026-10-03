// Firma / verificación del JWT de sesión. Sin dependencias de Node para poder
// usarse también en proxy.ts.
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "gym_session";
/** Último gimnasio usado en el login (solo para prellenar el formulario). */
export const EMPRESA_COOKIE = "gym_empresa";

export type SessionPayload = {
  /** id de usuario ("0" en sesiones de plataforma) */
  sub: string;
  username: string;
  rol: string;
  /** Empresa (gimnasio) a la que pertenece la sesión */
  empresaId: number;
  /**
   * "usuario": personal del gimnasio (se valida contra la tabla usuarios).
   * "plataforma": administrador del panel central que entró a esta empresa (sin usuario local).
   */
  tipo: "usuario" | "plataforma";
};

function secretKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET no está configurado (mínimo 32 caracteres)");
  }
  return new TextEncoder().encode(secret);
}

export function sessionHours() {
  return Number(process.env.AUTH_SESSION_HOURS ?? 10);
}

export async function signSession(payload: SessionPayload, horas = sessionHours()) {
  return new SignJWT({ username: payload.username, rol: payload.rol, empresaId: payload.empresaId, tipo: payload.tipo })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${horas}h`)
    .sign(secretKey());
}

export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    const empresaId = Number(payload.empresaId);
    // Tokens anteriores a multiempresa no traen empresaId: se invalidan (vuelve a iniciar sesión)
    if (!payload.sub || !Number.isInteger(empresaId) || empresaId <= 0) return null;
    return {
      sub: payload.sub,
      username: String(payload.username ?? ""),
      rol: String(payload.rol ?? ""),
      empresaId,
      tipo: payload.tipo === "plataforma" ? "plataforma" : "usuario",
    };
  } catch {
    return null;
  }
}
