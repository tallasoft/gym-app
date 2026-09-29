// Firma / verificación del JWT de sesión. Sin dependencias de Node para poder
// usarse también en proxy.ts.
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "gym_session";

export type SessionPayload = {
  sub: string; // id de usuario
  username: string;
  rol: string;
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

export async function signSession(payload: SessionPayload) {
  return new SignJWT({ username: payload.username, rol: payload.rol })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${sessionHours()}h`)
    .sign(secretKey());
}

export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (!payload.sub) return null;
    return {
      sub: payload.sub,
      username: String(payload.username ?? ""),
      rol: String(payload.rol ?? ""),
    };
  } catch {
    return null;
  }
}
