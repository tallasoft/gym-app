"use client";

import * as React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  Delete,
  Expand,
  IdCard,
  Loader2,
  Moon,
  RotateCcw,
  ScanFace,
  Shrink,
  Sun,
  UserRound,
  Users,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import { registrarIngresoDni } from "@/actions/asistencia";
import type { ResultadoIngreso } from "@/server/asistencia";
import { useEscanerFacial, type TextosEscaner } from "@/components/app/face-recognition";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/misc";
import { formatDate, formatTime } from "@/lib/dates";
import { cn, initials } from "@/lib/utils";

type IngresoItem = {
  id: number;
  fechaHoraIngreso: Date;
  socio: { id: number; nombreCompleto: string; dni: string };
};

type Modo = "dni" | "facial";


export function KioscoClient({
  empresa,
  ingresosIniciales,
}: {
  empresa: { nombre: string; logoUrl: string | null };
  ingresosIniciales: IngresoItem[];
}) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();

  // Estados de control
  const [modo, setModo] = React.useState<Modo>("dni");
  const [dni, setDni] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [sound, setSound] = React.useState(true);
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const [result, setResult] = React.useState<ResultadoIngreso | null>(null);
  const [recentIngresos, setRecentIngresos] = React.useState<IngresoItem[]>(ingresosIniciales);

  // Reloj en tiempo real
  const [timeStr, setTimeStr] = React.useState("");
  const [dateStr, setDateStr] = React.useState("");

  const inputRef = React.useRef<HTMLInputElement>(null);
  const busyRef = React.useRef(false);
  const soundRef = React.useRef(sound);
  const countdownRef = React.useRef<NodeJS.Timeout | null>(null);

  React.useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

  // Actualizar reloj cada segundo
  React.useEffect(() => {
    function updateClock() {
      const now = new Date();
      setTimeStr(
        now.toLocaleTimeString("es-PE", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        }),
      );
      setDateStr(
        now.toLocaleDateString("es-PE", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
      );
    }
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  // Detector de pantalla completa
  React.useEffect(() => {
    function onFullscreenChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }

  // Ejecución de registro
  const registrar = React.useCallback(
    async (valorDni: string): Promise<ResultadoIngreso | null> => {
      if (busyRef.current) return null;
      busyRef.current = true;
      setBusy(true);

      let res: ResultadoIngreso;
      try {
        const r = await registrarIngresoDni(valorDni);
        res = r.ok ? r.data : { ok: false, motivo: r.error };
      } catch {
        res = { ok: false, motivo: "Error de conexión. Intente nuevamente." };
      }

      setResult(res);
      if (soundRef.current) feedbackAudio(res);

      if (res.ok) {
        setRecentIngresos((prev) => [
          {
            id: Date.now(),
            fechaHoraIngreso: new Date(),
            socio: {
              id: res.socio.id,
              nombreCompleto: res.socio.nombreCompleto,
              dni: res.socio.dni,
            },
          },
          ...prev.slice(0, 9),
        ]);
        router.refresh();
      }

      busyRef.current = false;
      setBusy(false);

      // Auto-cerrar resultado tras 7 segundos
      if (countdownRef.current) clearTimeout(countdownRef.current);
      countdownRef.current = setTimeout(() => {
        setResult(null);
        setDni("");
      }, 7000);

      return res;
    },
    [router],
  );

  // Mantener foco en el input DNI
  const focusInput = React.useCallback(() => {
    if (modo === "dni" && !busy && !result) {
      inputRef.current?.focus();
    }
  }, [modo, busy, result]);

  React.useEffect(() => {
    focusInput();
  }, [focusInput]);

  function handleKeyPress(digit: string) {
    if (busy || result) return;
    if (dni.length < 8) {
      const nuevo = dni + digit;
      setDni(nuevo);
      if (nuevo.length === 8) {
        setDni("");
        void registrar(nuevo);
      }
    }
  }

  function handleBackspace() {
    if (busy || result) return;
    setDni((prev) => prev.slice(0, -1));
  }

  function handleClear() {
    if (busy || result) return;
    setDni("");
  }

  return (
    <div className="relative flex min-h-screen flex-col bg-background text-foreground select-none">
      {/* ── BARRA SUPERIOR DEL KIOSCO ── */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-card px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5">
            {empresa.logoUrl ? (
              <Image
                src={empresa.logoUrl}
                alt={empresa.nombre}
                width={36}
                height={36}
                className="size-9 rounded-md object-contain"
              />
            ) : (
              <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-sm font-medium text-primary-foreground">
                {empresa.nombre.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <h1 className="text-base font-medium sm:text-lg">{empresa.nombre}</h1>
              <p className="text-xs text-muted-foreground">Control de acceso</p>
            </div>
          </div>

        {/* Reloj central */}
        <div className="hidden flex-col items-center md:flex">
          <span className="tabular font-mono text-xl font-medium">{timeStr}</span>
          <span className="text-xs text-muted-foreground">{dateStr.charAt(0).toUpperCase() + dateStr.slice(1)}</span>
        </div>

        {/* Herramientas de pantalla */}
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setSound((s) => !s)}
            title={sound ? "Silenciar audio" : "Activar audio"}
          >
            {sound ? <Volume2 className="size-4 text-primary" /> : <VolumeX className="size-4 text-muted-foreground" />}
          </Button>

          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            title="Cambiar tema claro/oscuro"
          >
            {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={toggleFullscreen}
            className="gap-1.5 text-xs font-medium"
            title="Pantalla completa (F11)"
          >
            {isFullscreen ? <Shrink className="size-3.5" /> : <Expand className="size-3.5" />}
            <span className="hidden sm:inline">{isFullscreen ? "Salir" : "Pantalla completa"}</span>
          </Button>
        </div>
      </header>

      {/* ── CUERPO PRINCIPAL ── */}
      <main className="relative flex flex-1 flex-col items-center justify-center p-4 sm:p-6 lg:p-8">
        {/* Selector de Modo */}
        <div className="mb-6 flex items-center rounded-xl border bg-muted/60 p-1.5 shadow-xs">
          <button
            type="button"
            onClick={() => {
              setModo("dni");
              setResult(null);
            }}
            className={cn(
              "flex cursor-pointer items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium transition-colors",
              modo === "dni"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <IdCard className="size-4" />
            <span>Por DNI</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setModo("facial");
              setResult(null);
            }}
            className={cn(
              "flex cursor-pointer items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium transition-colors",
              modo === "facial"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <ScanFace className="size-4" />
            <span>Reconocimiento facial</span>
          </button>
        </div>

        {/* ── MODAL DE RESULTADO / FEEDBACK ── */}
        {result && (
          <div className="animate-in fade-in-0 absolute inset-0 z-40 flex items-center justify-center bg-background/90 p-4">
            <div
              className={cn(
                "animate-in fade-in-0 slide-in-from-bottom-2 relative w-full max-w-xl overflow-hidden rounded-2xl border p-6 shadow-xl duration-300 sm:p-8",
                result.ok
                  ? "border-success/40 bg-card"
                  : "border-destructive/40 bg-card",
              )}
            >
              <div className="flex flex-col items-center text-center">
                <div
                  className={cn(
                    "mb-4 flex size-20 items-center justify-center rounded-full text-white",
                    result.ok ? "bg-success" : "bg-destructive",
                  )}
                >
                  {result.ok ? <CheckCircle2 className="size-12" /> : <XCircle className="size-12" />}
                </div>

                <Badge tone={result.ok ? "success" : "danger"} className="h-7 px-3 text-[13px]">
                  {result.ok ? "Acceso concedido" : "Acceso denegado"}
                </Badge>

                {result.socio ? (
                  <>
                    <h2 className="mt-3 text-3xl leading-tight font-medium sm:text-4xl">
                      {result.socio.nombreCompleto}
                    </h2>
                    <p className="tabular mt-1 font-mono text-base text-muted-foreground">
                      DNI: {result.socio.dni}
                    </p>
                  </>
                ) : (
                  <h2 className="mt-3 text-2xl font-medium text-destructive">
                    Identificación no válida
                  </h2>
                )}

                {result.ok ? (
                  <div className="mt-6 grid w-full grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="flex flex-col items-center rounded-xl border bg-muted/30 p-3">
                      <CreditCard className="mb-1 size-5 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">Plan</span>
                      <span className="truncate font-medium">{result.plan || "Regular"}</span>
                    </div>
                    <div className="flex flex-col items-center rounded-xl border bg-muted/30 p-3">
                      <CalendarDays className="mb-1 size-5 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">Vence</span>
                      <span className="tabular font-mono">{formatDate(result.venceEl)}</span>
                    </div>
                    <div className="flex flex-col items-center rounded-xl border bg-muted/30 p-3">
                      <Clock className="mb-1 size-5 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">Hora</span>
                      <span className="tabular font-mono">{formatTime(result.hora)}</span>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 w-full rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-center">
                    <p className="text-base font-medium text-foreground">
                      {limpiarMotivoTexto(result.motivo)}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Por favor acérquese a recepción para regularizar su estado.
                    </p>
                  </div>
                )}

                <div className="mt-6 flex w-full items-center justify-between gap-4">
                  <div className="flex-1">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div key={result.ok ? String(result.hora) : result.motivo} className="h-full origin-left animate-[cuenta-regresiva_7s_linear_forwards] bg-primary" />
                    </div>
                    <p className="mt-1 text-left text-[11px] text-muted-foreground">Se reiniciará automáticamente…</p>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (countdownRef.current) clearTimeout(countdownRef.current);
                      setResult(null);
                      setDni("");
                    }}
                  >
                    Siguiente
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── MODO DNI ── */}
        {modo === "dni" && (
          <div className="flex w-full max-w-md flex-col items-center">
            {/* Input invisible para pistolas lectoras de código de barras / RFID */}
            <input
              ref={inputRef}
              type="text"
              inputMode="numeric"
              maxLength={8}
              value={dni}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "").slice(0, 8);
                setDni(v);
                if (v.length === 8) {
                  setDni("");
                  void registrar(v);
                }
              }}
              className="sr-only"
              autoFocus
            />

            {/* Pantalla visual de DNI */}
            <div
              onClick={() => inputRef.current?.focus()}
              className="relative flex h-24 w-full cursor-pointer flex-col items-center justify-center rounded-2xl border border-border bg-card p-4 shadow-xs transition-colors hover:border-foreground/20 dark:shadow-none"
            >
              <span className="text-[13px] text-muted-foreground">
                {busy ? "Validando ingreso…" : "Digita o escanea tu DNI"}
              </span>

              <div className="tabular mt-1 font-mono text-4xl font-medium tracking-[0.3em] text-foreground sm:text-5xl">
                {dni.padEnd(8, "•")}
              </div>

              {busy && (
                <div className="absolute right-4 top-1/2 -translate-y-1/2">
                  <Loader2 className="size-6 animate-spin text-primary" />
                </div>
              )}
            </div>

            {/* Teclado Táctil Virtual (Pantallas táctiles / Tablets) */}
            <div className="mt-6 grid w-full grid-cols-3 gap-3">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => handleKeyPress(String(num))}
                  disabled={busy}
                  className="flex h-16 cursor-pointer items-center justify-center rounded-xl border border-border bg-card font-mono text-2xl font-medium shadow-xs transition-[transform,background-color,color] active:scale-[0.97] active:bg-primary active:text-primary-foreground disabled:opacity-50 dark:shadow-none"
                >
                  {num}
                </button>
              ))}

              <button
                type="button"
                onClick={handleClear}
                disabled={busy || !dni}
                className="flex h-16 cursor-pointer items-center justify-center rounded-xl border border-destructive/20 bg-destructive/10 text-sm font-medium text-destructive transition-[transform,background-color] active:scale-[0.97] disabled:opacity-40"
              >
                Limpiar
              </button>

              <button
                type="button"
                onClick={() => handleKeyPress("0")}
                disabled={busy}
                className="flex h-16 cursor-pointer items-center justify-center rounded-xl border border-border bg-card font-mono text-2xl font-medium shadow-xs transition-[transform,background-color,color] active:scale-[0.97] active:bg-primary active:text-primary-foreground disabled:opacity-50 dark:shadow-none"
              >
                0
              </button>

              <button
                type="button"
                onClick={handleBackspace}
                disabled={busy || !dni}
                className="flex h-16 cursor-pointer items-center justify-center rounded-xl border border-border bg-card text-muted-foreground shadow-xs transition-[transform,color] active:scale-[0.97] hover:text-foreground disabled:opacity-40 dark:shadow-none"
                title="Borrar dígito"
              >
                <Delete className="size-6" />
              </button>
            </div>
          </div>
        )}

        {/* ── MODO FACIAL ── */}
        {modo === "facial" && (
          <div className="w-full max-w-xl">
            <KioscoFacialScanner onMatch={registrar} />
          </div>
        )}
      </main>

      {/* ── BARRA INFERIOR DE ÚLTIMOS INGRESOS ── */}
      <footer className="border-t border-border bg-card px-4 py-3 sm:px-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Users className="size-4" />
            <span>Últimos ingresos hoy</span>
          </div>
          <span className="tabular font-mono text-xs text-muted-foreground">
            Total hoy: {recentIngresos.length}
          </span>
        </div>

        <div className="mt-2 flex gap-3 overflow-x-auto pb-1 scrollbar-none">
          {recentIngresos.slice(0, 6).map((item) => (
            <div
              key={item.id}
              className="flex shrink-0 items-center gap-2 rounded-lg border border-border bg-background px-3 py-1.5"
            >
              <Avatar fallback={initials(item.socio.nombreCompleto)} className="size-6 text-[10px]" />
              <div className="min-w-0">
                <p className="truncate text-xs font-medium">{item.socio.nombreCompleto}</p>
                <p className="tabular font-mono text-[11px] text-muted-foreground">{formatTime(item.fechaHoraIngreso)}</p>
              </div>
            </div>
          ))}
          {recentIngresos.length === 0 && (
            <p className="py-1 text-xs text-muted-foreground">No hay ingresos registrados todavía.</p>
          )}
        </div>
      </footer>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// COMPONENTE: Scanner Facial para Kiosco
// ─────────────────────────────────────────────────────────────

const TEXTOS_ESCANER: TextosEscaner = {
  idle: "Ubíquese de frente a la cámara",
  cargandoModelos: "Cargando modelos de IA…",
  sinRostros: "No hay socios con rostro registrado todavía.",
  camara: "Activando cámara…",
  buscando: "Rostro detectado — verificando…",
  verificando: (pct) => `Identificando (${pct}%)…`,
  registrado: (s) => `Ingreso registrado. Siguiente en ${s} s`,
  noRegistrado: (s) => `Acceso no registrado. Siguiente en ${s} s`,
};

function KioscoFacialScanner({ onMatch }: { onMatch: (dni: string) => Promise<ResultadoIngreso | null> }) {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const {
    status,
    rostroVisible: faceDetected,
    rostros: rostrosCount,
    reintentar,
  } = useEscanerFacial(videoRef, onMatch, TEXTOS_ESCANER);

  const toneCls = {
    info: "bg-black/60 text-white",
    success: "bg-success text-white",
    warning: "bg-warning text-black",
    danger: "bg-destructive text-white",
  }[status.tone];

  return (
    <div className="space-y-3">
      <div className="relative mx-auto aspect-[4/3] w-full overflow-hidden rounded-2xl bg-neutral-950 shadow-xl ring-1 ring-border">
        <video ref={videoRef} muted playsInline className="size-full -scale-x-100 object-cover" />

        {/* Óvalo de enfoque facial */}
        <div
          className={cn(
            "pointer-events-none absolute top-1/2 left-1/2 aspect-[3/4] h-[72%] -translate-x-1/2 -translate-y-1/2 rounded-[45%] border-2 border-dashed transition-[border-color,transform] duration-300",
            faceDetected ? "border-success scale-102" : "border-white/40",
          )}
        />

        {/* Badge de estado en vivo */}
        <div className="absolute inset-x-0 bottom-3 flex justify-center px-3">
          <div className={cn("flex max-w-full items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold shadow-lg backdrop-blur", toneCls)}>
            {status.loading ? <Loader2 className="size-4 shrink-0 animate-spin" /> : <Camera className="size-4 shrink-0" />}
            <span className="truncate">{status.text}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center gap-3 text-xs text-muted-foreground">
        {rostrosCount !== null && <span>{rostrosCount} socios con rostro registrado</span>}
        {status.tone === "danger" && (
          <Button variant="outline" size="sm" onClick={reintentar}>
            <RotateCcw className="size-3.5" /> Reintentar
          </Button>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// UTILIDADES: Audio y Voz
// ─────────────────────────────────────────────────────────────

function limpiarMotivoTexto(m: string) {
  return m.replace(/^ACCESO DENEGADO\.\s*/i, "");
}

let audioCtx: AudioContext | null = null;

function emitirTono(ok: boolean) {
  try {
    const Ctor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    audioCtx ??= new Ctor();
    const ctx = audioCtx;
    if (ctx.state === "suspended") void ctx.resume();
    const notes = ok ? [660, 990] : [330, 220];
    const dur = ok ? 0.12 : 0.2;
    notes.forEach((freq, i) => {
      const t = ctx.currentTime + i * (dur + 0.03);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = ok ? "sine" : "square";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(ok ? 0.18 : 0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur);
    });
  } catch {
    /* audio no disponible */
  }
}

function pronunciar(texto: string) {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = "es-PE";
    const voices = synth.getVoices();
    const voice = voices.find((v) => v.lang === "es-PE") ?? voices.find((v) => v.lang.toLowerCase().startsWith("es"));
    if (voice) u.voice = voice;
    u.rate = 1.05;
    synth.speak(u);
  } catch {
    /* voz no disponible */
  }
}

function feedbackAudio(res: ResultadoIngreso) {
  emitirTono(res.ok);
  if (res.ok) {
    const nombre = res.socio.nombreCompleto.split(/\s+/)[0] ?? "";
    pronunciar(`Bienvenido, ${nombre}. Acceso concedido.`);
  } else {
    pronunciar(`Acceso denegado. ${limpiarMotivoTexto(res.motivo)}`);
  }
}
