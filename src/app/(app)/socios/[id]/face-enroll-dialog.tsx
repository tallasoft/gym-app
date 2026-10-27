"use client";

import * as React from "react";
import { AlertCircle, Camera, CheckCircle2, Loader2, ScanFace, Trash2, VideoOff } from "lucide-react";
import { toast } from "sonner";
import { guardarRostro } from "@/actions/socios";
import { loadHuman, faceSimilarity } from "@/components/app/human-loader";
import { useAction } from "@/components/app/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const MAX_MUESTRAS = 3;

const PASOS_GUIA = [
  "Muestra 1: Mire de frente y centrado con expresión natural.",
  "Muestra 2: Gire levemente la cabeza (~10°) o sonría.",
  "Muestra 3: Incline ligeramente o varíe la distancia a la cámara.",
];

type Fase = "cargando" | "listo" | "error";

/**
 * Registro facial: abre la cámara, detecta el rostro con Human.js y captura
 * hasta 3 embeddings que se guardan como JSON (array de arrays).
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
  const [actual, setActual] = React.useState<number[] | null>(null);
  const [score, setScore] = React.useState<number | null>(null);
  const [calidadOk, setCalidadOk] = React.useState(false);
  const [muestras, setMuestras] = React.useState<number[][]>([]);
  const { pending, exec } = useAction();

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
    setMuestras([]);
    setActual(null);
    setScore(null);
    setCalidadOk(false);
    setMensaje("Cargando modelos de reconocimiento…");

    (async () => {
      try {
        const human = await loadHuman();
        if (cancel) return;
        humanRef.current = human;
        setMensaje("Iniciando cámara…");
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este navegador no permite acceder a la cámara.");
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280, min: 640 },
            height: { ideal: 720, min: 480 },
            facingMode: "user",
          },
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
        setMensaje(PASOS_GUIA[0]);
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

  // Bucle de detección y evaluación de calidad.
  React.useEffect(() => {
    if (!open || fase !== "listo") return;
    let alive = true;
    let busy = false;
    const id = setInterval(async () => {
      const video = videoRef.current;
      const human = humanRef.current;
      if (!alive || busy || !video || !human || video.readyState < 2) return;
      busy = true;
      try {
        const result = await human.detect(video);
        if (!alive) return;
        const face = result?.face?.[0];
        if (face?.embedding?.length) {
          const emb = Array.from(face.embedding as ArrayLike<number>);
          const sc = typeof face.score === "number" ? face.score : 1;
          const boxW = Array.isArray(face.box) ? face.box[2] : 200;

          setActual(emb);
          setScore(sc);

          if (sc < 0.6) {
            setCalidadOk(false);
            setMensaje("Rostro con baja nitidez o poca luz. Mejore la iluminación.");
          } else if (boxW > 0 && boxW < 110) {
            setCalidadOk(false);
            setMensaje("Acérquese más a la cámara para mayor detalle.");
          } else {
            setCalidadOk(true);
            setMensaje(PASOS_GUIA[muestras.length] ?? "Rostro óptimo. Listo para capturar.");
          }
        } else {
          setActual(null);
          setScore(null);
          setCalidadOk(false);
          setMensaje(PASOS_GUIA[muestras.length] ?? "Colóquese frente a la cámara…");
        }
      } catch (e) {
        console.error("Detección facial", e);
      } finally {
        busy = false;
      }
    }, 450);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [open, fase, muestras.length]);

  function capturar() {
    if (!actual) {
      toast.error("No se detecta un rostro en este momento.");
      return;
    }
    if (!calidadOk) {
      toast.warning("El rostro está muy lejos o poco iluminado. Ajusta tu posición.");
      return;
    }
    if (muestras.length >= MAX_MUESTRAS) return;

    if (muestras.length > 0) {
      const muySimilar = muestras.some((m) => faceSimilarity(humanRef.current, m, actual) > 0.97);
      if (muySimilar) {
        toast.info("Muestra guardada. Para la siguiente, varía ligeramente el ángulo o expresión.");
      } else {
        toast.success(`Muestra ${muestras.length + 1} capturada`);
      }
    } else {
      toast.success("Muestra 1 capturada");
    }

    setMuestras((m) => [...m, actual]);
  }

  function guardar() {
    if (!muestras.length) return;
    exec(() => guardarRostro(socioId, JSON.stringify(muestras)), {
      success: "Registro facial guardado",
      onSuccess: () => onOpenChange(false),
    });
  }

  const detectado = !!actual;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ScanFace className="size-4 text-primary" /> Registro facial
          </DialogTitle>
          <DialogDescription>
            Captura hasta {MAX_MUESTRAS} muestras del rostro de <span className="font-medium text-foreground">{nombre}</span> con
            ligeras variaciones de ángulo para mejorar el reconocimiento.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4 sm:grid-cols-[1fr_200px]">
          <div
            className={cn(
              "relative aspect-[4/3] overflow-hidden rounded-lg border-2 bg-black transition-colors",
              !detectado ? "border-border" : calidadOk ? "border-success" : "border-warning",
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
              <div
                className={cn(
                  "absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium transition-colors",
                  !detectado ? "bg-black/60 text-white" : calidadOk ? "bg-success/85 text-white" : "bg-warning/90 text-black",
                )}
              >
                {detectado ? (
                  calidadOk ? <CheckCircle2 className="size-3.5 shrink-0" /> : <AlertCircle className="size-3.5 shrink-0" />
                ) : (
                  <Loader2 className="size-3.5 shrink-0 animate-spin" />
                )}
                <span className="truncate">{mensaje}</span>
                {detectado && score != null && <span className="opacity-80">({Math.round(score * 100)}%)</span>}
              </div>
            )}
          </div>

          <div className="grid content-start gap-3">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Muestras ({muestras.length}/{MAX_MUESTRAS})
            </p>
            {Array.from({ length: MAX_MUESTRAS }).map((_, i) => {
              const ok = i < muestras.length;
              return (
                <div
                  key={i}
                  className={cn(
                    "flex h-10 items-center justify-between rounded-md border px-3 text-sm",
                    ok ? "border-success/30 bg-success/5 text-success" : "border-dashed text-muted-foreground",
                  )}
                >
                  <span className="flex items-center gap-2">
                    {ok ? <CheckCircle2 className="size-4" /> : <ScanFace className="size-4" />}
                    Muestra {i + 1}
                  </span>
                  {ok && (
                    <button
                      type="button"
                      onClick={() => setMuestras((m) => m.filter((_, j) => j !== i))}
                      className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      aria-label={`Quitar muestra ${i + 1}`}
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
              onClick={capturar}
              disabled={fase !== "listo" || !detectado || !calidadOk || muestras.length >= MAX_MUESTRAS}
            >
              <Camera /> Capturar muestra
            </Button>
            <p className="text-xs text-muted-foreground">
              Guardar reemplaza el registro facial anterior del socio.
            </p>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={guardar} disabled={!muestras.length} loading={pending}>
            Guardar registro ({muestras.length}/{MAX_MUESTRAS})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
