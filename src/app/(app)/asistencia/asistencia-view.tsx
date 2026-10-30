"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  Filter,
  History,
  IdCard,
  Loader2,
  RotateCcw,
  ScanFace,
  ScanLine,
  Search,
  UserRound,
  Users,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import { registrarIngresoDni, obtenerRostros, type RostroSocio } from "@/actions/asistencia";
import type { ResultadoIngreso } from "@/server/asistencia";
import { loadHuman, faceSimilarity } from "@/components/app/human-loader";
import { PageHeader, EmptyState } from "@/components/app/page-header";
import { DataTable, Segmented, type Column } from "@/components/app/data-table";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/misc";
import { formatDate, formatDateTime, formatTime } from "@/lib/dates";
import { cn, initials } from "@/lib/utils";

type Ingreso = {
  id: number;
  fechaHoraIngreso: Date;
  socio: { id: number; nombreCompleto: string; dni: string };
};

type Tab = "control" | "historial";
type Modo = "dni" | "facial";

const UMBRAL_SIMILITUD = 0.65;
const MARGEN_MINIMO = 0.05;
const FRAMES_CONFIRMACION = 2;
const COOLDOWN_MS = 15_000;

export function AsistenciaView({
  canRegistrar,
  ingresosHoy,
  historial,
  totalHistorial,
  maxHistorial,
  filtros,
  initialTab,
}: {
  canRegistrar: boolean;
  ingresosHoy: Ingreso[];
  historial: Ingreso[];
  totalHistorial: number;
  maxHistorial: number;
  filtros: { desde: string; hasta: string; q: string };
  initialTab: Tab;
}) {
  const [tab, setTab] = React.useState<Tab>(initialTab);

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} className="space-y-6">
      <PageHeader
        title="Control de acceso"
        description="Registra el ingreso de los socios por DNI o reconocimiento facial."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canRegistrar && (
              <Button asChild variant="outline" size="sm">
                <Link href="/kiosco" target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="size-4" />
                  <span>Modo Kiosco (Otra pestaña)</span>
                </Link>
              </Button>
            )}
            <TabsList>
              <TabsTrigger value="control">
                <ScanLine /> Control
              </TabsTrigger>
              <TabsTrigger value="historial">
                <History /> Historial
              </TabsTrigger>
            </TabsList>
          </div>
        }
      />

      <TabsContent value="control">
        <div className={cn("grid gap-6", canRegistrar && "lg:grid-cols-[minmax(0,1fr)_360px]")}>
          {canRegistrar && <Kiosk active={tab === "control"} />}
          <IngresosHoy ingresos={ingresosHoy} expanded={!canRegistrar} />
        </div>
      </TabsContent>
      <TabsContent value="historial">
        <Historial
          key={`${filtros.desde}|${filtros.hasta}|${filtros.q}`}
          data={historial}
          total={totalHistorial}
          max={maxHistorial}
          filtros={filtros}
        />
      </TabsContent>
    </Tabs>
  );
}

// ───────────────────────────── Kiosco de registro ─────────────────────────────

function Kiosk({ active }: { active: boolean }) {
  const router = useRouter();
  const [modo, setModo] = React.useState<Modo>("dni");
  const [dni, setDni] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [sound, setSound] = React.useState(true);
  const [result, setResult] = React.useState<{ res: ResultadoIngreso; key: number } | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const busyRef = React.useRef(false);
  const soundRef = React.useRef(sound);
  const modoRef = React.useRef(modo);
  const activeRef = React.useRef(active);

  React.useEffect(() => {
    soundRef.current = sound;
    modoRef.current = modo;
    activeRef.current = active;
  });

  const registrar = React.useCallback(
    async (value: string): Promise<ResultadoIngreso | null> => {
      if (busyRef.current) return null;
      busyRef.current = true;
      setBusy(true);
      let res: ResultadoIngreso;
      try {
        const r = await registrarIngresoDni(value);
        res = r.ok ? r.data : { ok: false, motivo: r.error };
      } catch {
        res = { ok: false, motivo: "No se pudo conectar con el servidor. Intenta nuevamente." };
      }
      setResult({ res, key: Date.now() });
      if (soundRef.current) feedback(res);
      if (res.ok) router.refresh();
      busyRef.current = false;
      setBusy(false);
      return res;
    },
    [router],
  );

  // El resultado vuelve al estado de espera tras unos segundos.
  React.useEffect(() => {
    if (!result) return;
    const id = setTimeout(() => setResult(null), 12_000);
    return () => clearTimeout(id);
  }, [result]);

  // Mantener el foco en el campo DNI (modo kiosco).
  const focusInput = React.useCallback(() => {
    if (modoRef.current === "dni" && activeRef.current) inputRef.current?.focus();
  }, []);

  React.useEffect(() => {
    if (modo === "dni" && active && !busy) focusInput();
  }, [modo, active, busy, focusInput]);

  function onBlur() {
    setTimeout(() => {
      const el = document.activeElement;
      if (!el || el === document.body) focusInput();
    }, 150);
  }

  function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const v = e.target.value.replace(/\D/g, "").slice(0, 8);
    if (v.length === 8) {
      setDni("");
      void registrar(v);
    } else {
      setDni(v);
    }
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="items-center border-b pb-4">
        <div>
          <CardTitle>Registrar ingreso</CardTitle>
          <CardDescription>
            {modo === "dni" ? "Digita o escanea el DNI del socio." : "El socio debe mirar de frente a la cámara."}
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Segmented<Modo>
            value={modo}
            onChange={(v) => {
              setModo(v);
              setResult(null);
            }}
            options={[
              { value: "dni", label: <><IdCard className="size-4" /> DNI</> },
              { value: "facial", label: <><ScanFace className="size-4" /> Facial</> },
            ]}
          />
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setSound((s) => !s)}
            aria-label={sound ? "Silenciar" : "Activar sonido"}
            title={sound ? "Silenciar" : "Activar sonido"}
          >
            {sound ? <Volume2 /> : <VolumeX />}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 pt-5">
        {modo === "dni" ? (
          <div className="mx-auto w-full max-w-md py-4">
            <Label htmlFor="dni-kiosk" className="mb-2 justify-center text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Número de DNI
            </Label>
            <div className="relative">
              <input
                id="dni-kiosk"
                ref={inputRef}
                value={dni}
                onChange={onChange}
                onBlur={onBlur}
                inputMode="numeric"
                autoComplete="off"
                autoFocus
                maxLength={8}
                placeholder="••••••••"
                disabled={busy}
                aria-label="DNI del socio"
                className="tabular h-20 w-full rounded-xl border-2 border-input bg-card text-center font-mono text-4xl font-semibold tracking-[0.35em] shadow-xs outline-none transition placeholder:text-muted-foreground/40 focus:border-primary focus:ring-4 focus:ring-primary/15 disabled:opacity-60 sm:text-5xl"
              />
              {busy && (
                <Loader2 className="absolute top-1/2 right-4 size-6 -translate-y-1/2 animate-spin text-muted-foreground" />
              )}
            </div>
            <div className="mt-3 flex items-center justify-center gap-1.5" aria-hidden>
              {Array.from({ length: 8 }).map((_, i) => (
                <span
                  key={i}
                  className={cn("h-1.5 w-6 rounded-full bg-muted transition-colors", i < dni.length && "bg-primary")}
                />
              ))}
            </div>
            <p className="mt-3 text-center text-xs text-muted-foreground">
              El ingreso se registra automáticamente al completar los 8 dígitos.
            </p>
          </div>
        ) : (
          active && <FacialScanner onMatch={registrar} />
        )}

        <ResultCard result={result?.res ?? null} busy={busy} />
      </CardContent>
    </Card>
  );
}

function ResultCard({ result, busy }: { result: ResultadoIngreso | null; busy: boolean }) {
  if (!result) {
    return (
      <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-muted/30 p-6 text-center">
        {busy ? (
          <>
            <Loader2 className="size-7 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Validando acceso…</p>
          </>
        ) : (
          <>
            <UserRound className="size-7 text-muted-foreground/60" />
            <p className="text-sm font-medium text-muted-foreground">Esperando ingreso…</p>
          </>
        )}
      </div>
    );
  }

  if (result.ok) {
    return (
      <div
        role="status"
        className="animate-in fade-in-0 zoom-in-95 rounded-xl border border-success/30 bg-success/10 p-5 sm:p-6"
      >
        <div className="flex items-start gap-4">
          <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-success text-white shadow-sm">
            <CheckCircle2 className="size-8" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold tracking-wide text-success uppercase">Acceso concedido</p>
            <p className="mt-0.5 truncate text-2xl font-semibold tracking-tight sm:text-3xl">{result.socio.nombreCompleto}</p>
            <p className="tabular text-sm text-muted-foreground">DNI {result.socio.dni}</p>
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <ResultItem icon={<CreditCard />} label="Plan" value={result.plan || "—"} />
          <ResultItem icon={<CalendarDays />} label="Vence" value={formatDate(result.venceEl)} />
          <ResultItem icon={<Clock />} label="Hora de ingreso" value={formatTime(result.hora)} />
        </dl>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="animate-in fade-in-0 zoom-in-95 rounded-xl border border-destructive/30 bg-destructive/10 p-5 sm:p-6"
    >
      <div className="flex items-start gap-4">
        <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-destructive text-white shadow-sm">
          <XCircle className="size-8" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold tracking-wide text-destructive uppercase">Acceso denegado</p>
          {result.socio && (
            <>
              <p className="mt-0.5 truncate text-2xl font-semibold tracking-tight sm:text-3xl">{result.socio.nombreCompleto}</p>
              <p className="tabular text-sm text-muted-foreground">DNI {result.socio.dni}</p>
            </>
          )}
          <p className="mt-3 rounded-lg bg-card/70 px-3 py-2 text-sm font-medium text-foreground ring-1 ring-destructive/20">
            {limpiarMotivo(result.motivo)}
          </p>
        </div>
      </div>
    </div>
  );
}

function ResultItem({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-lg bg-card/80 px-3 py-2.5 ring-1 ring-success/20">
      <span className="text-success [&_svg]:size-4">{icon}</span>
      <div className="min-w-0">
        <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{label}</dt>
        <dd className="truncate text-sm font-semibold">{value}</dd>
      </div>
    </div>
  );
}

// ───────────────────────────── Reconocimiento facial ─────────────────────────────

type ScanStatus = { text: string; tone: "info" | "success" | "warning" | "danger"; loading?: boolean };

const STATUS_IDLE: ScanStatus = { text: "Alinee su rostro frente a la cámara.", tone: "info" };

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function bestMatch(human: unknown, embedding: number[], rostros: RostroSocio[]) {
  let best: RostroSocio | null = null;
  let topScore = 0;
  let secondScore = 0;

  for (const r of rostros) {
    let socioMax = 0;
    for (const d of r.descriptors) {
      if (d.length !== embedding.length) continue;
      const s = faceSimilarity(human, embedding, d);
      if (s > socioMax) socioMax = s;
    }
    if (socioMax > topScore) {
      secondScore = topScore;
      topScore = socioMax;
      best = r;
    } else if (socioMax > secondScore) {
      secondScore = socioMax;
    }
  }

  if (!best || topScore < UMBRAL_SIMILITUD) return null;
  // Si hay más de un socio con rostro registrado, descartar coincidencias ambiguas
  if (rostros.length > 1 && topScore - secondScore < MARGEN_MINIMO) {
    return null;
  }
  return { socio: best, similarity: topScore };
}

function cameraError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "Permiso de cámara denegado. Habilítalo en el navegador.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No se encontró ninguna cámara conectada.";
  if (name === "NotReadableError") return "La cámara está siendo usada por otra aplicación.";
  return e instanceof Error ? e.message : "No se pudo iniciar el reconocimiento facial.";
}

function FacialScanner({ onMatch }: { onMatch: (dni: string) => Promise<ResultadoIngreso | null> }) {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const onMatchRef = React.useRef(onMatch);
  const [status, setStatus] = React.useState<ScanStatus>({ text: "Preparando…", tone: "info", loading: true });
  const [faceOn, setFaceOn] = React.useState(false);
  const [rostros, setRostros] = React.useState<number | null>(null);
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    onMatchRef.current = onMatch;
  });

  React.useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    const video = videoRef.current;

    (async () => {
      try {
        setStatus({ text: "Cargando modelos de reconocimiento…", tone: "info", loading: true });
        const human = await loadHuman();
        if (cancelled) return;

        setStatus({ text: "Cargando rostros registrados…", tone: "info", loading: true });
        const r = await obtenerRostros();
        if (cancelled) return;
        if (!r.ok) throw new Error(r.error);
        const lista = r.data;
        setRostros(lista.length);
        if (!lista.length) {
          setStatus({
            text: "No hay socios con rostro registrado. Regístralo desde la ficha del socio.",
            tone: "warning",
          });
          return;
        }

        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este navegador no permite acceder a la cámara.");
        setStatus({ text: "Iniciando cámara…", tone: "info", loading: true });
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: "user",
              width: { ideal: 1280, min: 640 },
              height: { ideal: 720, min: 480 },
            },
            audio: false,
          });
        } catch (e) {
          throw new Error(cameraError(e));
        }
        if (cancelled || !video) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        video.srcObject = stream;
        await video.play().catch(() => undefined);
        setStatus(STATUS_IDLE);

        let consecutiveMatches = 0;
        let lastMatchedId: number | null = null;

        while (!cancelled) {
          if (video.readyState < 2) {
            await sleep(300);
            continue;
          }
          let embedding: number[] | null = null;
          try {
            const result = await human.detect(video);
            const face = result?.face?.[0];
            const scoreVal = typeof face?.score === "number" ? face.score : null;
            // Filtrar detecciones con baja confianza (desenfoque o sombras)
            if (face?.embedding?.length && (scoreVal === null || scoreVal >= 0.55)) {
              embedding = Array.from(face.embedding as ArrayLike<number>);
            }
          } catch (e) {
            console.error("[facial] detect", e);
          }
          if (cancelled) break;

          if (!embedding) {
            consecutiveMatches = 0;
            lastMatchedId = null;
            setFaceOn(false);
            setStatus(STATUS_IDLE);
            await sleep(350);
            continue;
          }
          setFaceOn(true);

          const match = bestMatch(human, embedding, lista);
          if (!match) {
            consecutiveMatches = 0;
            lastMatchedId = null;
            setStatus({ text: "Rostro detectado — buscando coincidencia…", tone: "info" });
            await sleep(350);
            continue;
          }

          // Confirmación multi-frame: requiere consistencia en lecturas consecutivas
          if (match.socio.id === lastMatchedId) {
            consecutiveMatches++;
          } else {
            consecutiveMatches = 1;
            lastMatchedId = match.socio.id;
          }

          if (consecutiveMatches < FRAMES_CONFIRMACION) {
            setStatus({
              text: `Verificando identidad (${Math.round(match.similarity * 100)}%)…`,
              tone: "info",
              loading: true,
            });
            await sleep(150);
            continue;
          }

          // Confirmado con éxito
          consecutiveMatches = 0;
          lastMatchedId = null;
          setStatus({ text: `Identificado: ${match.socio.nombreCompleto}`, tone: "success", loading: true });
          const res = await onMatchRef.current(match.socio.dni);

          const end = Date.now() + COOLDOWN_MS;
          while (!cancelled && Date.now() < end) {
            const s = Math.ceil((end - Date.now()) / 1000);
            setStatus(
              res?.ok
                ? { text: `Ingreso registrado. Próxima detección en ${s} s`, tone: "success" }
                : { text: `Acceso no registrado. Próxima detección en ${s} s`, tone: "warning" },
            );
            await sleep(1000);
          }
          setFaceOn(false);
          setStatus(STATUS_IDLE);
        }
      } catch (e) {
        if (!cancelled) setStatus({ text: e instanceof Error ? e.message : "Error en el reconocimiento facial.", tone: "danger" });
      }
    })();

    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
      if (video) video.srcObject = null;
    };
  }, [attempt]);

  const toneCls = {
    info: "bg-black/60 text-white",
    success: "bg-success text-white",
    warning: "bg-warning text-black",
    danger: "bg-destructive text-white",
  }[status.tone];

  return (
    <div className="space-y-2">
      <div className="relative mx-auto aspect-[4/3] w-full max-w-xl overflow-hidden rounded-xl bg-neutral-950">
        <video ref={videoRef} muted playsInline className="size-full -scale-x-100 object-cover" />
        {/* Guía de encuadre */}
        <div
          className={cn(
            "pointer-events-none absolute top-1/2 left-1/2 aspect-[3/4] h-[72%] -translate-x-1/2 -translate-y-1/2 rounded-[45%] border-2 border-dashed transition-colors",
            faceOn ? "border-success" : "border-white/40",
          )}
        />
        <div className="absolute inset-x-0 bottom-0 flex justify-center p-3">
          <div className={cn("flex max-w-full items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium shadow-lg backdrop-blur", toneCls)}>
            {status.loading ? <Loader2 className="size-4 shrink-0 animate-spin" /> : <Camera className="size-4 shrink-0" />}
            <span className="truncate">{status.text}</span>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-center gap-3 text-xs text-muted-foreground">
        {rostros !== null && <span className="tabular">{rostros} rostros registrados</span>}
        {status.tone === "danger" && (
          <Button variant="outline" size="sm" onClick={() => setAttempt((a) => a + 1)}>
            <RotateCcw /> Reintentar
          </Button>
        )}
      </div>
    </div>
  );
}

// ───────────────────────────── Ingresos de hoy ─────────────────────────────

function IngresosHoy({ ingresos, expanded }: { ingresos: Ingreso[]; expanded: boolean }) {
  const unicos = React.useMemo(() => new Set(ingresos.map((i) => i.socio.id)).size, [ingresos]);
  return (
    <Card className="lg:self-start">
      <CardHeader className="border-b pb-4">
        <div>
          <CardTitle>Ingresos de hoy</CardTitle>
          <CardDescription>
            {unicos} {unicos === 1 ? "socio" : "socios"} distintos
          </CardDescription>
        </div>
        <Badge tone="success" className="tabular text-sm">
          {ingresos.length}
        </Badge>
      </CardHeader>
      {ingresos.length === 0 ? (
        <EmptyState icon={<Users />} title="Aún no hay ingresos" description="Los ingresos registrados hoy aparecerán aquí." />
      ) : (
        <ul className={cn("divide-y overflow-y-auto", expanded ? "max-h-[70vh]" : "max-h-[560px]")}>
          {ingresos.map((i, idx) => (
            <li key={i.id} className={cn("flex items-center gap-3 px-5 py-2.5", idx === 0 && "bg-success/5")}>
              <Avatar fallback={initials(i.socio.nombreCompleto)} />
              <div className="min-w-0 flex-1">
                <Link href={`/socios/${i.socio.id}`} className="block truncate text-sm font-medium hover:underline">
                  {i.socio.nombreCompleto}
                </Link>
                <p className="tabular text-xs text-muted-foreground">DNI {i.socio.dni}</p>
              </div>
              <span className="tabular shrink-0 text-xs font-medium text-muted-foreground">{formatTime(i.fechaHoraIngreso)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ───────────────────────────── Historial ─────────────────────────────

function Historial({
  data,
  total,
  max,
  filtros,
}: {
  data: Ingreso[];
  total: number;
  max: number;
  filtros: { desde: string; hasta: string; q: string };
}) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [desde, setDesde] = React.useState(filtros.desde);
  const [hasta, setHasta] = React.useState(filtros.hasta);
  const [q, setQ] = React.useState(filtros.q);

  function aplicar(e?: React.FormEvent) {
    e?.preventDefault();
    const params = new URLSearchParams({ tab: "historial" });
    if (desde) params.set("desde", desde);
    if (hasta) params.set("hasta", hasta);
    if (q.trim()) params.set("q", q.trim());
    startTransition(() => router.push(`/asistencia?${params.toString()}`));
  }

  function limpiar() {
    startTransition(() => router.push("/asistencia?tab=historial"));
  }

  const unicos = React.useMemo(() => new Set(data.map((i) => i.socio.id)).size, [data]);

  const columns: Column<Ingreso>[] = [
    {
      key: "socio",
      header: "Socio",
      sort: (r) => r.socio.nombreCompleto,
      cell: (r) => (
        <div className="flex items-center gap-2.5">
          <Avatar fallback={initials(r.socio.nombreCompleto)} className="size-7" />
          <Link href={`/socios/${r.socio.id}`} className="font-medium hover:underline">
            {r.socio.nombreCompleto}
          </Link>
        </div>
      ),
    },
    { key: "dni", header: "DNI", sort: (r) => r.socio.dni, cell: (r) => <span className="tabular">{r.socio.dni}</span> },
    {
      key: "fecha",
      header: "Fecha y hora",
      sort: (r) => r.fechaHoraIngreso,
      cell: (r) => <span className="tabular">{formatDateTime(r.fechaHoraIngreso)}</span>,
    },
  ];

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="pt-5">
          <form onSubmit={aplicar} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[180px_180px_minmax(0,1fr)_auto]">
            <div className="grid gap-1.5">
              <Label htmlFor="h-desde" className="text-[13px] text-foreground/80">Desde</Label>
              <Input id="h-desde" type="date" value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="h-hasta" className="text-[13px] text-foreground/80">Hasta</Label>
              <Input id="h-hasta" type="date" value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} />
            </div>
            <div className="grid gap-1.5 sm:col-span-2 lg:col-span-1">
              <Label htmlFor="h-q" className="text-[13px] text-foreground/80">Socio</Label>
              <div className="relative">
                <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="h-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre o DNI" className="pl-8" />
              </div>
            </div>
            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-1">
              <Button type="submit" loading={pending}>
                {!pending && <Filter />} Filtrar
              </Button>
              <Button type="button" variant="ghost" onClick={limpiar} disabled={pending}>
                Limpiar
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <Badge tone="muted" className="tabular">{total} ingresos</Badge>
        <Badge tone="muted" className="tabular">{unicos} socios distintos</Badge>
        <span>
          del {formatDate(filtros.desde)} al {formatDate(filtros.hasta)}
        </span>
        {total > max && (
          <span className="text-xs">· Se muestran los {max} más recientes; acota el rango para ver el resto.</span>
        )}
      </div>

      <DataTable
        data={data}
        columns={columns}
        rowKey={(r) => r.id}
        pageSize={20}
        emptyTitle="Sin ingresos"
        emptyDescription="No hay registros de asistencia para los filtros seleccionados."
      />
    </div>
  );
}

// ───────────────────────────── Voz y sonido ─────────────────────────────

function limpiarMotivo(m: string) {
  return m.replace(/^ACCESO DENEGADO\.\s*/i, "");
}

let audioCtx: AudioContext | null = null;

function tone(ok: boolean) {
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

function speak(text: string) {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "es-PE";
    const voices = synth.getVoices();
    const voice = voices.find((v) => v.lang === "es-PE") ?? voices.find((v) => v.lang.toLowerCase().startsWith("es"));
    if (voice) u.voice = voice;
    u.rate = 1.05;
    synth.speak(u);
  } catch {
    /* síntesis de voz no disponible */
  }
}

function feedback(res: ResultadoIngreso) {
  tone(res.ok);
  if (res.ok) {
    const nombre = res.socio.nombreCompleto.split(/\s+/)[0] ?? "";
    speak(`Bienvenido, ${nombre}. Acceso concedido.`);
  } else {
    speak(`Acceso denegado. ${limpiarMotivo(res.motivo)}`);
  }
}
