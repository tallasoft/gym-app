"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, Loader2, RotateCcw, ScanFace, Trash2, VideoOff } from "lucide-react";
import { toast } from "sonner";
import { guardarRostro } from "@/actions/socios";
import { loadHuman, faceSimilarity } from "@/components/app/human-loader";
import { MAX_MUESTRAS_ROSTRO, MIN_MUESTRAS_ROSTRO } from "@/lib/rostro";
import { useAction } from "@/components/app/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** Fotogramas válidos seguidos que se juntan por muestra; se guarda el más representativo. */
const FOTOGRAMAS_POR_MUESTRA = 4;
/** Confianza mínima de la detección para aceptar el fotograma. */
const CONFIANZA_MINIMA = 0.6;
/** Ancho mínimo del rostro en píxeles (más lejos pierde detalle). */
const ANCHO_MINIMO_PX = 110;
/**
 * Similitud mínima de cada muestra con la primera (de frente): evita guardar otra persona o una
 * captura defectuosa. Human considera coincidencia una similitud mayor a 0.5.
 */
const SIMILITUD_MISMA_PERSONA = 0.5;

type Angulos = { yaw: number; pitch: number };

/** Ángulos en radianes (0.15 ≈ 9°, 0.25 ≈ 14°, 0.6 ≈ 34°). */
type Pose = {
  clave: "frente" | "lado1" | "lado2" | "vertical" | "frente2";
  titulo: string;
  guia: string;
  cumple: (a: Angulos, ladoPrevio: number | null) => boolean;
};

const lateral = (a: Angulos) => Math.abs(a.yaw) >= 0.2 && Math.abs(a.yaw) <= 0.6 && Math.abs(a.pitch) <= 0.25;
const frontal = (a: Angulos) => Math.abs(a.yaw) <= 0.15 && Math.abs(a.pitch) <= 0.15;

const POSES: Pose[] = [
  { clave: "frente", titulo: "De frente", guia: "Mire de frente a la cámara, expresión natural.", cumple: frontal },
  { clave: "lado1", titulo: "Girado a un lado", guia: "Gire levemente la cabeza hacia un lado.", cumple: lateral },
  {
    clave: "lado2",
    titulo: "Girado al otro lado",
    guia: "Ahora gire levemente hacia el otro lado.",
    cumple: (a, previo) => lateral(a) && (previo === null || Math.sign(a.yaw) !== Math.sign(previo)),
  },
  {
    clave: "vertical",
    titulo: "Mentón arriba o abajo",
    guia: "Levante o baje levemente el mentón.",
    cumple: (a) => Math.abs(a.pitch) >= 0.15 && Math.abs(a.pitch) <= 0.5 && Math.abs(a.yaw) <= 0.2,
  },
  { clave: "frente2", titulo: "De frente otra vez", guia: "Vuelva a mirar de frente a la cámara.", cumple: frontal },
];

type Muestra = { embedding: number[]; yaw: number };
type Fase = "cargando" | "listo" | "error";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Fotograma más parecido al resto (descarta lecturas con ruido). */
function masRepresentativo(human: unknown, frames: number[][]): number[] {
  let mejor = frames[0];
  let mejorSuma = -1;
  for (const f of frames) {
    let suma = 0;
    for (const g of frames) if (g !== f) suma += faceSimilarity(human, f, g);
    if (suma > mejorSuma) {
      mejorSuma = suma;
      mejor = f;
    }
  }
  return mejor;
}

/**
 * Registro facial guiado: abre la cámara, pide 5 posiciones (de frente, a cada lado, mentón y de
 * frente otra vez) verificando el ángulo real de la cara, y captura sola cada muestra cuando la
 * posición y la calidad son correctas. Cada muestra es el mejor de varios fotogramas seguidos.
 */
export function FaceEnrollDialog({
  open,
  onOpenChange,
  socioId,
  nombre,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  socioId: number;
  nombre: string;
}) {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const humanRef = React.useRef<any>(null);
  const [fase, setFase] = React.useState<Fase>("cargando");
  const [mensaje, setMensaje] = React.useState("Cargando modelos de reconocimiento…");
  const [detectado, setDetectado] = React.useState(false);
  const [calidadOk, setCalidadOk] = React.useState(false);
  const [progreso, setProgreso] = React.useState(0);
  const [muestras, setMuestras] = React.useState<(Muestra | null)[]>(() => POSES.map(() => null));
  const muestrasRef = React.useRef(muestras);
  const { pending, exec } = useAction();

  React.useEffect(() => {
    muestrasRef.current = muestras;
  }, [muestras]);

  const total = muestras.filter(Boolean).length;
  const siguiente = muestras.findIndex((m) => !m);

  const detener = React.useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  // Inicializa modelos + cámara al abrir; libera la cámara al cerrar.
  React.useEffect(() => {
    if (!open) return;
    let cancel = false;
    setFase("cargando");
    setMuestras(POSES.map(() => null));
    setDetectado(false);
    setCalidadOk(false);
    setProgreso(0);
    setMensaje("Cargando modelos de reconocimiento…");

    (async () => {
      try {
        const human = await loadHuman();
        if (cancel) return;
        humanRef.current = human;
        setMensaje("Iniciando cámara…");
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este navegador no permite acceder a la cámara.");
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280, min: 640 }, height: { ideal: 720, min: 480 }, facingMode: "user" },
          audio: false,
        });
        if (cancel) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }
        setFase("listo");
      } catch (e) {
        if (cancel) return;
        const msg =
          e instanceof DOMException && e.name === "NotAllowedError"
            ? "Permiso de cámara denegado. Habilítalo en el navegador."
            : e instanceof Error
              ? e.message
              : "No se pudo iniciar el reconocimiento facial.";
        setFase("error");
        setMensaje(msg);
      }
    })();

    return () => {
      cancel = true;
      detener();
    };
  }, [open, detener]);

  // Bucle de detección: calidad, posición y captura automática.
  React.useEffect(() => {
    if (!open || fase !== "listo") return;
    let alive = true;
    let frames: number[][] = [];
    let poseFrames = -1;

    (async () => {
      while (alive) {
        const video = videoRef.current;
        const human = humanRef.current;
        const actuales = muestrasRef.current;
        const idx = actuales.findIndex((m) => !m);
        if (!video || !human || video.readyState < 2 || idx === -1) {
          await sleep(150);
          continue;
        }
        if (idx !== poseFrames) {
          frames = [];
          poseFrames = idx;
          setProgreso(0);
        }
        const pose = POSES[idx];

        let face;
        try {
          face = (await human.detect(video))?.face?.[0];
        } catch (e) {
          console.error("Detección facial", e);
        }
        if (!alive) return;

        const fallo = (msg: string, hayRostro: boolean) => {
          frames = [];
          setProgreso(0);
          setDetectado(hayRostro);
          setCalidadOk(false);
          setMensaje(msg);
        };

        if (!face?.embedding?.length) {
          fallo(`${pose.titulo}: colóquese frente a la cámara.`, false);
          await sleep(120);
          continue;
        }
        const score = typeof face.score === "number" ? face.score : 1;
        const [bx, by, bw, bh] = Array.isArray(face.boxRaw) ? face.boxRaw : [0.3, 0.3, 0.4, 0.4];
        const anchoPx = Array.isArray(face.box) ? face.box[2] : ANCHO_MINIMO_PX;
        const cx = bx + bw / 2;
        const cy = by + bh / 2;

        if (score < CONFIANZA_MINIMA) {
          fallo("Rostro con baja nitidez o poca luz. Mejore la iluminación.", true);
        } else if (anchoPx < ANCHO_MINIMO_PX) {
          fallo("Acérquese más a la cámara.", true);
        } else if (cx < 0.25 || cx > 0.75 || cy < 0.2 || cy > 0.8) {
          fallo("Centre el rostro en el recuadro.", true);
        } else {
          const ang = face.rotation?.angle as Angulos | undefined;
          const ladoPrevio = POSES.findIndex((p) => p.clave === "lado1");
          const previo = actuales[ladoPrevio]?.yaw ?? null;
          // Sin ángulos (malla no disponible) no se puede verificar la posición: se acepta la guía
          if (ang && !pose.cumple(ang, pose.clave === "lado2" ? previo : null)) {
            fallo(`${pose.titulo}: ${pose.guia}`, true);
          } else {
            setDetectado(true);
            setCalidadOk(true);
            setMensaje(`${pose.titulo}: mantenga la posición…`);
            frames.push(Array.from(face.embedding as ArrayLike<number>));
            setProgreso(frames.length / FOTOGRAMAS_POR_MUESTRA);

            if (frames.length >= FOTOGRAMAS_POR_MUESTRA) {
              const embedding = masRepresentativo(human, frames);
              frames = [];
              setProgreso(0);
              const base = actuales.find(Boolean);
              if (base && faceSimilarity(human, base.embedding, embedding) < SIMILITUD_MISMA_PERSONA) {
                setCalidadOk(false);
                setMensaje("La captura no coincide con las anteriores. Debe ser la misma persona; intente de nuevo.");
                await sleep(1200);
                continue;
              }
              const nuevas = [...actuales];
              nuevas[idx] = { embedding, yaw: ang?.yaw ?? 0 };
              muestrasRef.current = nuevas;
              setMuestras(nuevas);
              toast.success(`Muestra ${idx + 1} capturada: ${pose.titulo.toLowerCase()}`);
              await sleep(600); // pausa para que cambie de posición
              continue;
            }
          }
        }
        await sleep(60);
      }
    })();

    return () => {
      alive = false;
    };
  }, [open, fase]);

  function quitar(i: number) {
    setMuestras((m) => m.map((x, j) => (j === i ? null : x)));
  }

  function guardar() {
    const lista = muestras.filter((m): m is Muestra => !!m).map((m) => m.embedding);
    if (lista.length < MIN_MUESTRAS_ROSTRO) return;
    exec(() => guardarRostro(socioId, JSON.stringify(lista)), {
      success: "Registro facial guardado",
      onSuccess: () => onOpenChange(false),
    });
  }

  const completo = siguiente === -1;
  const textoBarra = fase === "listo" && completo ? "Registro completo. Ya puede guardar." : mensaje;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ScanFace className="size-4 text-primary" /> Registro facial
          </DialogTitle>
          <DialogDescription>
            Se capturan {MAX_MUESTRAS_ROSTRO} muestras de <span className="font-medium text-foreground">{nombre}</span> en distintas
            posiciones. Siga las indicaciones: cada muestra se toma sola cuando la posición es correcta.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4 sm:grid-cols-[1fr_220px]">
          <div
            className={cn(
              "relative aspect-[4/3] overflow-hidden rounded-lg border-2 bg-black transition-colors",
              completo ? "border-success" : !detectado ? "border-border" : calidadOk ? "border-success" : "border-warning",
            )}
          >
            <video ref={videoRef} muted playsInline className="size-full -scale-x-100 object-cover" />
            {fase !== "listo" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 p-6 text-center text-sm text-white">
                {fase === "cargando" ? <Loader2 className="size-6 animate-spin" /> : <VideoOff className="size-6 text-destructive" />}
                <p>{mensaje}</p>
              </div>
            )}
            {fase === "listo" && (
              <>
                <div
                  className={cn(
                    "pointer-events-none absolute top-1/2 left-1/2 aspect-[3/4] h-[72%] -translate-x-1/2 -translate-y-1/2 rounded-[45%] border-2 border-dashed transition-colors",
                    calidadOk || completo ? "border-success" : "border-white/40",
                  )}
                />
                <div
                  className={cn(
                    "absolute inset-x-0 bottom-0 px-3 py-2 text-xs font-medium transition-colors",
                    completo || calidadOk ? "bg-success/85 text-white" : !detectado ? "bg-black/60 text-white" : "bg-warning/90 text-black",
                  )}
                >
                  <div className="flex items-center justify-center gap-2">
                    {completo || calidadOk ? (
                      <CheckCircle2 className="size-3.5 shrink-0" />
                    ) : detectado ? (
                      <AlertCircle className="size-3.5 shrink-0" />
                    ) : (
                      <Loader2 className="size-3.5 shrink-0 animate-spin" />
                    )}
                    <span className="truncate">{textoBarra}</span>
                  </div>
                  {!completo && progreso > 0 && (
                    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/30">
                      <div className="h-full bg-white transition-[width] duration-150" style={{ width: `${progreso * 100}%` }} />
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="grid content-start gap-2">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Muestras ({total}/{MAX_MUESTRAS_ROSTRO})
            </p>
            {POSES.map((p, i) => {
              const ok = !!muestras[i];
              const actual = i === siguiente && fase === "listo";
              return (
                <div
                  key={p.clave}
                  className={cn(
                    "flex h-10 items-center justify-between rounded-md border px-3 text-sm",
                    ok
                      ? "border-success/30 bg-success/5 text-success"
                      : actual
                        ? "border-primary/50 bg-primary/5 text-foreground"
                        : "border-dashed text-muted-foreground",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {ok ? (
                      <CheckCircle2 className="size-4 shrink-0" />
                    ) : actual ? (
                      <Loader2 className="size-4 shrink-0 animate-spin text-primary" />
                    ) : (
                      <ScanFace className="size-4 shrink-0" />
                    )}
                    <span className="truncate">{p.titulo}</span>
                  </span>
                  {ok && (
                    <button
                      type="button"
                      onClick={() => quitar(i)}
                      className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      aria-label={`Repetir muestra: ${p.titulo}`}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setMuestras(POSES.map(() => null))}
              disabled={fase !== "listo" || total === 0}
            >
              <RotateCcw /> Empezar de nuevo
            </Button>
            <p className="text-xs text-muted-foreground">
              Guardar reemplaza el registro facial anterior del socio. Mínimo {MIN_MUESTRAS_ROSTRO} muestras; con las{" "}
              {MAX_MUESTRAS_ROSTRO} se reconoce mejor.
            </p>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={guardar} disabled={total < MIN_MUESTRAS_ROSTRO} loading={pending}>
            Guardar registro ({total}/{MAX_MUESTRAS_ROSTRO})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
