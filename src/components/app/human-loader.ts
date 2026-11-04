"use client";

/**
 * Carga perezosa de Human.js (reconocimiento facial) desde CDN.
 * La instancia se cachea para reutilizarse entre registro facial y control de acceso.
 *
 * La versión va fija: los rostros registrados son embeddings del modelo de esta versión; si el CDN
 * sirviera otra, podrían dejar de coincidir. Cambiarla obliga a volver a registrar a los socios.
 */

const HUMAN_VERSION = "3.3.6";
const HUMAN_SRC = `https://cdn.jsdelivr.net/npm/@vladmandic/human@${HUMAN_VERSION}/dist/human.js`;
const MODELS_URL = `https://cdn.jsdelivr.net/npm/@vladmandic/human@${HUMAN_VERSION}/models/`;

export const HUMAN_CONFIG = {
  modelBasePath: MODELS_URL,
  backend: "webgl",
  // Sin caché entre fotogramas: cada lectura calcula el embedding del rostro actual (con caché,
  // al cambiar de persona podía seguir comparando el resultado del fotograma anterior)
  cacheSensitivity: 0,
  face: {
    enabled: true,
    detector: { enabled: true, rotation: true, return: true, maxDetected: 1 },
    mesh: { enabled: true },
    description: { enabled: true },
    iris: { enabled: false },
    emotion: { enabled: false },
    antispoof: { enabled: false },
    liveness: { enabled: false },
  },
  body: { enabled: false },
  hand: { enabled: false },
  object: { enabled: false },
  gesture: { enabled: false },
  segmentation: { enabled: false },
};

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    Human?: any;
  }
}

let scriptPromise: Promise<void> | null = null;
let instancePromise: Promise<any> | null = null;

function loadScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("Human solo está disponible en el navegador."));
  if (window.Human) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${HUMAN_SRC}"]`);
    const script = existing ?? document.createElement("script");
    const onLoad = () => (window.Human ? resolve() : reject(new Error("La librería de reconocimiento facial no se inicializó.")));
    const onError = () => {
      scriptPromise = null;
      script.remove();
      reject(new Error("No se pudo descargar la librería de reconocimiento facial. Verifica tu conexión."));
    };
    script.addEventListener("load", onLoad, { once: true });
    script.addEventListener("error", onError, { once: true });
    if (!existing) {
      script.src = HUMAN_SRC;
      script.async = true;
      script.crossOrigin = "anonymous";
      document.head.appendChild(script);
    }
  });
  return scriptPromise;
}

/** Devuelve una instancia de Human con los modelos cargados y precalentados (cacheada). */
export function loadHuman(): Promise<any> {
  if (instancePromise) return instancePromise;
  instancePromise = (async () => {
    await loadScript();
    const lib = window.Human;
    const HumanCtor = lib?.Human ?? lib?.default ?? lib;
    if (typeof HumanCtor !== "function") throw new Error("La librería de reconocimiento facial no es compatible.");
    const human = new HumanCtor(HUMAN_CONFIG);
    await human.load();
    try {
      await human.warmup();
    } catch {
      /* el precalentamiento es opcional */
    }
    return human;
  })().catch((e) => {
    instancePromise = null;
    throw e;
  });
  return instancePromise;
}

/** Similitud (0..1) entre dos embeddings usando la API de Human si está disponible o similitud coseno normalizada. */
export function faceSimilarity(human: any, a: number[], b: number[]): number {
  if (human?.match?.similarity) {
    try {
      const s = human.match.similarity(a, b);
      if (typeof s === "number" && !Number.isNaN(s)) {
        return Math.max(0, Math.min(1, s));
      }
    } catch {
      // Continuar con respaldo
    }
  }
  // Respaldo robusto: similitud coseno normalizada (0..1)
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < n; i++) {
    const ai = a[i];
    const bi = b[i];
    dot += ai * bi;
    normA += ai * ai;
    normB += bi * bi;
  }
  if (normA <= 0 || normB <= 0) return 0;
  const sim = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  return Math.max(0, Math.min(1, sim));
}

