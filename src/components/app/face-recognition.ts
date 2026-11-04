"use client";

import * as React from "react";
import { obtenerRostros, type RostroSocio } from "@/actions/asistencia";
import type { ResultadoIngreso } from "@/server/asistencia";
import { faceSimilarity, loadHuman } from "@/components/app/human-loader";

/**
 * Reconocimiento facial compartido por el control de asistencia y el kiosco.
 *
 * Cada lectura compara el embedding del rostro con todas las muestras de cada socio (se queda con la
 * mejor por socio). Una coincidencia se acepta si supera el umbral y le saca margen al segundo socio
 * más parecido; si es muy alta se acepta al instante, si no, se pide una segunda lectura igual.
 */

/** Similitud mínima para considerar que es el socio (escala 0..1 de Human). */
export const UMBRAL_SIMILITUD = 0.65;
/** Con esta similitud o más se acepta en una sola lectura. */
export const UMBRAL_INMEDIATO = 0.75;
/** Diferencia mínima con el segundo socio más parecido (evita confundir parecidos). */
export const MARGEN_MINIMO = 0.05;
/** Lecturas seguidas del mismo socio que se piden cuando la similitud no es inmediata. */
export const LECTURAS_CONFIRMACION = 2;
/** Confianza mínima de la detección para usar el embedding (desenfoque, sombras). */
export const CONFIANZA_MINIMA = 0.55;
/** Pausa tras registrar un ingreso antes de volver a detectar. */
export const COOLDOWN_MS = 15_000;

/** Video para reconocer: no hace falta más resolución (el modelo recorta y escala el rostro). */
export const VIDEO_RECONOCIMIENTO: MediaTrackConstraints = {
  facingMode: "user",
  width: { ideal: 640 },
  height: { ideal: 480 },
};

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export type Coincidencia = { socio: RostroSocio; similitud: number };

/** Socio más parecido al embedding, o null si no supera el umbral o es ambiguo. */
export function mejorCoincidencia(human: unknown, embedding: number[], rostros: RostroSocio[]): Coincidencia | null {
  let mejor: RostroSocio | null = null;
  let primero = 0;
  let segundo = 0;
  for (const r of rostros) {
    let max = 0;
    for (const d of r.descriptors) {
      if (d.length !== embedding.length) continue;
      const s = faceSimilarity(human, embedding, d);
      if (s > max) max = s;
    }
    if (max > primero) {
      segundo = primero;
      primero = max;
      mejor = r;
    } else if (max > segundo) {
      segundo = max;
    }
  }
  if (!mejor || primero < UMBRAL_SIMILITUD) return null;
  if (rostros.length > 1 && primero - segundo < MARGEN_MINIMO) return null;
  return { socio: mejor, similitud: primero };
}

export function errorCamara(e: unknown): string {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "Permiso de cámara denegado. Habilítalo en el navegador.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No se encontró ninguna cámara conectada.";
  if (name === "NotReadableError") return "La cámara está siendo usada por otra aplicación.";
  return e instanceof Error ? e.message : "No se pudo iniciar el reconocimiento facial.";
}

export type EstadoEscaner = { text: string; tone: "info" | "success" | "warning" | "danger"; loading?: boolean };

export type TextosEscaner = {
  idle: string;
  cargandoModelos: string;
  sinRostros: string;
  camara: string;
  buscando: string;
  verificando: (pct: number) => string;
  registrado: (s: number) => string;
  noRegistrado: (s: number) => string;
};

/**
 * Bucle de reconocimiento sobre un <video>: carga modelos y rostros, abre la cámara y llama a
 * onMatch(dni) al identificar a un socio. Devuelve el estado para pintar la interfaz.
 */
export function useEscanerFacial(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  onMatch: (dni: string) => Promise<ResultadoIngreso | null>,
  textos: TextosEscaner,
) {
  const onMatchRef = React.useRef(onMatch);
  const textosRef = React.useRef(textos);
  const [status, setStatus] = React.useState<EstadoEscaner>({ text: textos.cargandoModelos, tone: "info", loading: true });
  const [rostroVisible, setRostroVisible] = React.useState(false);
  const [rostros, setRostros] = React.useState<number | null>(null);
  const [intento, setIntento] = React.useState(0);

  React.useEffect(() => {
    onMatchRef.current = onMatch;
    textosRef.current = textos;
  });

  React.useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    const video = videoRef.current;
    const t = textosRef.current;
    const idle: EstadoEscaner = { text: t.idle, tone: "info" };

    (async () => {
      try {
        setStatus({ text: t.cargandoModelos, tone: "info", loading: true });
        // Modelos y rostros en paralelo
        const [human, r] = await Promise.all([loadHuman(), obtenerRostros()]);
        if (cancelled) return;
        if (!r.ok) throw new Error(r.error);
        const lista = r.data;
        setRostros(lista.length);
        if (!lista.length) {
          setStatus({ text: t.sinRostros, tone: "warning" });
          return;
        }

        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este navegador no permite acceder a la cámara.");
        setStatus({ text: t.camara, tone: "info", loading: true });
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: VIDEO_RECONOCIMIENTO, audio: false });
        } catch (e) {
          throw new Error(errorCamara(e));
        }
        if (cancelled || !video) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        video.srcObject = stream;
        await video.play().catch(() => undefined);
        setStatus(idle);

        let seguidas = 0;
        let ultimoId: number | null = null;

        while (!cancelled) {
          if (video.readyState < 2) {
            await sleep(100);
            continue;
          }
          let embedding: number[] | null = null;
          try {
            const result = await human.detect(video);
            const face = result?.face?.[0];
            const score = typeof face?.score === "number" ? face.score : null;
            if (face?.embedding?.length && (score === null || score >= CONFIANZA_MINIMA)) {
              embedding = Array.from(face.embedding as ArrayLike<number>);
            }
          } catch (e) {
            console.error("[facial] detect", e);
          }
          if (cancelled) break;

          if (!embedding) {
            seguidas = 0;
            ultimoId = null;
            setRostroVisible(false);
            setStatus(idle);
            await sleep(120); // sin rostro: no hace falta leer a máxima velocidad
            continue;
          }
          setRostroVisible(true);

          const match = mejorCoincidencia(human, embedding, lista);
          if (!match) {
            seguidas = 0;
            ultimoId = null;
            setStatus({ text: t.buscando, tone: "info" });
            await sleep(0);
            continue;
          }

          seguidas = match.socio.id === ultimoId ? seguidas + 1 : 1;
          ultimoId = match.socio.id;
          if (match.similitud < UMBRAL_INMEDIATO && seguidas < LECTURAS_CONFIRMACION) {
            setStatus({ text: t.verificando(Math.round(match.similitud * 100)), tone: "info", loading: true });
            await sleep(0);
            continue;
          }

          seguidas = 0;
          ultimoId = null;
          setStatus({ text: `Identificado: ${match.socio.nombreCompleto}`, tone: "success", loading: true });
          const res = await onMatchRef.current(match.socio.dni);

          const fin = Date.now() + COOLDOWN_MS;
          while (!cancelled && Date.now() < fin) {
            const s = Math.ceil((fin - Date.now()) / 1000);
            setStatus(res?.ok ? { text: t.registrado(s), tone: "success" } : { text: t.noRegistrado(s), tone: "warning" });
            await sleep(1000);
          }
          setRostroVisible(false);
          setStatus(idle);
        }
      } catch (e) {
        if (!cancelled) setStatus({ text: e instanceof Error ? e.message : "Error en el reconocimiento facial.", tone: "danger" });
      }
    })();

    return () => {
      cancelled = true;
      stream?.getTracks().forEach((tr) => tr.stop());
      if (video) video.srcObject = null;
    };
  }, [intento, videoRef]);

  return { status, rostroVisible, rostros, reintentar: () => setIntento((a) => a + 1) };
}
